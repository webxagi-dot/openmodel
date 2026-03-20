"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type CollectionItemDraft = {
  resourceType: "model" | "dataset" | "skill" | "organization";
  resourceSlug: string;
  note: string;
};

type CollectionEditorFormProps = {
  mode: "create" | "edit";
  actionPath: string;
  initialValue?: {
    slug: string;
    title: string;
    summary: string;
    description: string;
    isPublic: boolean;
    items: CollectionItemDraft[];
  };
};

const resourceTypes: CollectionItemDraft["resourceType"][] = ["model", "dataset", "skill", "organization"];

const emptyItem: CollectionItemDraft = {
  resourceType: "model",
  resourceSlug: "",
  note: ""
};

export function CollectionEditorForm({ mode, actionPath, initialValue }: CollectionEditorFormProps) {
  const router = useRouter();
  const [slug, setSlug] = useState(initialValue?.slug || "");
  const [title, setTitle] = useState(initialValue?.title || "");
  const [summary, setSummary] = useState(initialValue?.summary || "");
  const [description, setDescription] = useState(initialValue?.description || "");
  const [isPublic, setIsPublic] = useState(initialValue?.isPublic ?? true);
  const [items, setItems] = useState<CollectionItemDraft[]>(initialValue?.items.length ? initialValue.items : [emptyItem]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateItem(index: number, patch: Partial<CollectionItemDraft>) {
    setItems((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  function addItem() {
    setItems((current) => [...current, emptyItem]);
  }

  function removeItem(index: number) {
    setItems((current) => (current.length === 1 ? current : current.filter((_, itemIndex) => itemIndex !== index)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch(actionPath, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...(mode === "create" ? { slug } : {}),
          title,
          summary,
          description,
          isPublic,
          items
        })
      });

      const payload = (await response.json()) as {
        error?: string;
        collection?: { slug: string };
      };

      if (!response.ok || !payload.collection) {
        throw new Error(payload.error || "Unable to save collection");
      }

      router.push(`/collections/${payload.collection.slug}`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save collection");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <div className="card-actions">
        <div>
          <h2>{mode === "create" ? "Create collection" : "Edit collection"}</h2>
          <p>
            Bundle together open resources with notes so other builders can reuse your stack instead of rebuilding it from scratch.
          </p>
        </div>
      </div>

      <div className="form-grid two-column-form">
        <label className="field">
          <span>Collection slug</span>
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="production-open-releases"
            disabled={mode === "edit"}
          />
        </label>
        <label className="field">
          <span>Visibility</span>
          <select value={isPublic ? "public" : "private"} onChange={(event) => setIsPublic(event.target.value === "public")}>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </label>
        <label className="field field-full">
          <span>Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Production-ready open releases"
          />
        </label>
        <label className="field field-full">
          <span>Summary</span>
          <textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Summarize why this stack matters and who it helps."
            rows={3}
          />
        </label>
        <label className="field field-full">
          <span>Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Add longer context, selection criteria, and update expectations."
            rows={5}
          />
        </label>
      </div>

      <div className="stack small-gap">
        <div className="card-actions">
          <div>
            <h3>Collection items</h3>
            <p>Add models, datasets, skills, or organizations by type and slug.</p>
          </div>
          <button type="button" className="button button-secondary button-small" onClick={addItem}>
            Add item
          </button>
        </div>

        {items.map((item, index) => (
          <div key={`${item.resourceType}-${index}`} className="catalog-card stack small-gap">
            <div className="form-grid two-column-form">
              <label className="field">
                <span>Resource type</span>
                <select value={item.resourceType} onChange={(event) => updateItem(index, { resourceType: event.target.value as CollectionItemDraft["resourceType"] })}>
                  {resourceTypes.map((resourceType) => (
                    <option key={resourceType} value={resourceType}>
                      {resourceType}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Resource slug</span>
                <input
                  value={item.resourceSlug}
                  onChange={(event) => updateItem(index, { resourceSlug: event.target.value })}
                  placeholder="atlas-7b-instruct"
                />
              </label>
              <label className="field field-full">
                <span>Curator note</span>
                <textarea
                  value={item.note}
                  onChange={(event) => updateItem(index, { note: event.target.value })}
                  placeholder="Why is this resource in the collection?"
                  rows={3}
                />
              </label>
            </div>
            <div className="card-actions">
              <span className="muted">Order follows the list from top to bottom.</span>
              {items.length > 1 ? (
                <button type="button" className="button button-secondary button-small" onClick={() => removeItem(index)}>
                  Remove item
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? (mode === "create" ? "Creating..." : "Saving...") : mode === "create" ? "Create collection" : "Save changes"}
        </button>
        <Link href="/collections" className="button button-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
