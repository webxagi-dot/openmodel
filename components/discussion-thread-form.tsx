"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type DiscussionThreadFormProps = {
  canPost: boolean;
  initialResourceType?: string | null;
  initialResourceSlug?: string | null;
};

const resourceTypes = [
  { value: "model", label: "Model" },
  { value: "dataset", label: "Dataset" },
  { value: "skill", label: "Skill" },
  { value: "organization", label: "Organization" }
] as const;

export function DiscussionThreadForm({
  canPost,
  initialResourceType,
  initialResourceSlug
}: DiscussionThreadFormProps) {
  const router = useRouter();
  const [resourceType, setResourceType] = useState(initialResourceType || "model");
  const [resourceSlug, setResourceSlug] = useState(initialResourceSlug || "");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/discussions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          title,
          body,
          resourceType,
          resourceSlug
        })
      });

      const payload = (await response.json()) as {
        error?: string;
        thread?: { id: string };
      };

      if (!response.ok || !payload.thread) {
        throw new Error(payload.error || "Unable to create discussion thread");
      }

      setTitle("");
      setBody("");
      router.push(`/discussions/${payload.thread.id}`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create discussion thread");
    } finally {
      setPending(false);
    }
  }

  if (!canPost) {
    return (
      <article className="detail-section stack">
        <h2>Start a discussion</h2>
        <div className="notice notice-info">
          Sign in to open community threads around models, datasets, skills, and organizations.
        </div>
        <div className="card-actions">
          <Link href="/login" className="button button-primary">
            Sign in to post
          </Link>
        </div>
      </article>
    );
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit} id="create-thread">
      <h2>Start a discussion</h2>
      <div className="form-grid two-column-form">
        <label className="field">
          <span>Resource type</span>
          <select value={resourceType} onChange={(event) => setResourceType(event.target.value)}>
            {resourceTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Resource slug</span>
          <input
            value={resourceSlug}
            onChange={(event) => setResourceSlug(event.target.value)}
            placeholder="atlas-7b-instruct"
          />
        </label>
        <label className="field field-full">
          <span>Thread title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What should count as complete openness evidence here?"
          />
        </label>
        <label className="field field-full">
          <span>Discussion body</span>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Share the implementation question, product concern, or governance issue you want the community to discuss."
            rows={5}
          />
        </label>
      </div>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Publishing..." : "Publish thread"}
        </button>
        <span className="muted">Threads are public and attached to a catalog resource.</span>
      </div>
    </form>
  );
}
