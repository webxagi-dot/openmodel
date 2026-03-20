"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";

const artifactOptions = [
  { value: "evidence", label: "Evidence bundle" },
  { value: "card", label: "System card" },
  { value: "manifest", label: "Manifest" },
  { value: "benchmark", label: "Benchmark trace" },
  { value: "license", label: "License bundle" },
  { value: "logs", label: "Reviewer logs" },
  { value: "weights", label: "Weights mirror" },
  { value: "other", label: "Other" }
] as const;

type ArtifactUploadFormProps = {
  submissionId: string;
};

type ProxyUploadPlan = {
  mode: "proxy";
};

type MultipartUploadPlan = {
  mode: "multipart";
  artifactId: string;
  fileName: string;
  url: string;
  storagePath: string;
  uploadId: string;
  partSizeBytes: number;
  expiresInSeconds: number;
  parts: Array<{
    partNumber: number;
    byteOffset: number;
    contentLength: number;
    url: string;
  }>;
};

type DirectUploadInitResponse = {
  upload: ProxyUploadPlan | MultipartUploadPlan;
  error?: string;
};

async function parseErrorMessage(response: Response, fallback: string) {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error || fallback;
  } catch {
    return fallback;
  }
}

async function computeFileSha256(file: File) {
  if (!globalThis.crypto?.subtle) {
    return undefined;
  }

  const buffer = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

export function ArtifactUploadForm({ submissionId }: ArtifactUploadFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [label, setLabel] = useState("");
  const [artifactType, setArtifactType] = useState<(typeof artifactOptions)[number]["value"]>("evidence");
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function uploadViaProxy(selectedFile: File) {
    const body = new FormData();
    body.append("label", label);
    body.append("artifactType", artifactType);
    body.append("file", selectedFile);

    const response = await fetch(`/api/submissions/${submissionId}/artifacts`, {
      method: "POST",
      body
    });

    if (!response.ok) {
      throw new Error(await parseErrorMessage(response, "Unable to upload artifact"));
    }
  }

  async function abortDirectUpload(upload: MultipartUploadPlan) {
    await fetch(`/api/submissions/${submissionId}/artifacts/direct/abort`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        artifactId: upload.artifactId,
        fileName: upload.fileName,
        storagePath: upload.storagePath,
        uploadId: upload.uploadId
      })
    }).catch(() => undefined);
  }

  async function uploadViaMultipart(selectedFile: File, checksumSha256: string | undefined) {
    const initResponse = await fetch(`/api/submissions/${submissionId}/artifacts/direct`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        label,
        artifactType,
        fileName: selectedFile.name || `${artifactType}.bin`,
        mimeType: selectedFile.type || undefined,
        sizeBytes: selectedFile.size,
        checksumSha256
      })
    });
    const initPayload = (await initResponse.json()) as DirectUploadInitResponse;

    if (!initResponse.ok) {
      throw new Error(initPayload.error || "Unable to initialize direct upload");
    }

    if (initPayload.upload.mode === "proxy") {
      await uploadViaProxy(selectedFile);
      return;
    }

    const upload = initPayload.upload;
    const completedParts: Array<{ partNumber: number; eTag: string }> = [];
    let completed = false;

    try {
      setUploadProgress(5);

      for (const part of upload.parts) {
        const chunk = selectedFile.slice(part.byteOffset, part.byteOffset + part.contentLength);
        const uploadPartResponse = await fetch(part.url, {
          method: "PUT",
          body: chunk
        });

        if (!uploadPartResponse.ok) {
          throw new Error(await parseErrorMessage(uploadPartResponse, `Unable to upload part ${part.partNumber}`));
        }

        const eTag = uploadPartResponse.headers.get("etag") || uploadPartResponse.headers.get("ETag");

        if (!eTag) {
          throw new Error(`Upload part ${part.partNumber} did not return an ETag`);
        }

        completedParts.push({
          partNumber: part.partNumber,
          eTag
        });
        setUploadProgress(Math.min(90, Math.round((completedParts.length / upload.parts.length) * 90)));
      }

      setUploadProgress(95);

      const completeResponse = await fetch(`/api/submissions/${submissionId}/artifacts/direct/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          artifactId: upload.artifactId,
          label,
          artifactType,
          fileName: upload.fileName,
          mimeType: selectedFile.type || undefined,
          sizeBytes: selectedFile.size,
          checksumSha256,
          storagePath: upload.storagePath,
          uploadId: upload.uploadId,
          parts: completedParts
        })
      });

      if (!completeResponse.ok) {
        throw new Error(await parseErrorMessage(completeResponse, "Unable to finalize direct upload"));
      }

      completed = true;
      setUploadProgress(100);
    } catch (uploadError) {
      if (!completed) {
        await abortDirectUpload(upload);
      }

      throw uploadError;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file) {
      setError("Choose a file to upload.");
      return;
    }

    setPending(true);
    setUploadProgress(null);
    setError(null);
    setMessage(null);

    try {
      const checksumSha256 = await computeFileSha256(file);

      await uploadViaMultipart(file, checksumSha256);

      setLabel("");
      setArtifactType("evidence");
      setFile(null);
      setMessage(`Uploaded ${file.name}.`);
      formRef.current?.reset();
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload artifact");
    } finally {
      setPending(false);
      setUploadProgress(null);
    }
  }

  return (
    <form ref={formRef} className="detail-section stack" onSubmit={handleSubmit}>
      <h2>Upload evidence</h2>
      <div className="form-grid">
        <label className="field">
          <span>Artifact label</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="e.g. Training recipe export"
            required
          />
        </label>

        <label className="field">
          <span>Artifact type</span>
          <select value={artifactType} onChange={(event) => setArtifactType(event.target.value as (typeof artifactOptions)[number]["value"])}>
            {artifactOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field field-full">
          <span>File</span>
          <input type="file" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required />
          <p className="form-help">Object storage mode uses signed multipart direct upload; local mode falls back to protected application uploads.</p>
        </label>
      </div>

      {pending && uploadProgress !== null ? (
        <div className="notice notice-info">
          {uploadProgress < 100
            ? `Uploading directly to artifact storage… ${uploadProgress}%`
            : "Finalizing artifact metadata…"}
        </div>
      ) : null}
      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending || !file || !label.trim()}>
          {pending ? "Uploading..." : "Upload artifact"}
        </button>
      </div>
    </form>
  );
}
