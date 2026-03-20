"use client";

import { useMemo, useState } from "react";

import { ModelCard } from "@/components/model-card";
import { Model } from "@/lib/types";

interface ModelExplorerProps {
  models: Model[];
}

const modalityOptions = ["All", "Text", "Code", "Vision"];
const taskOptions = [
  "All",
  "Chat",
  "Reasoning",
  "RAG",
  "Code Generation",
  "Agents",
  "VQA",
  "OCR",
  "Multimodal Chat"
];

export function ModelExplorer({ models }: ModelExplorerProps) {
  const [query, setQuery] = useState("");
  const [modality, setModality] = useState("All");
  const [task, setTask] = useState("All");

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();

    return models.filter((model) => {
      const matchesQuery =
        normalized.length === 0 ||
        [model.name, model.organization, model.summary, ...model.tasks, ...model.modalities]
          .join(" ")
          .toLowerCase()
          .includes(normalized);

      const matchesModality = modality === "All" || model.modalities.includes(modality);
      const matchesTask = task === "All" || model.tasks.includes(task);

      return matchesQuery && matchesModality && matchesTask;
    });
  }, [models, modality, query, task]);

  return (
    <div className="explorer-shell">
      <div className="toolbar">
        <label className="field">
          <span>Search</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search models, organizations, tasks"
          />
        </label>

        <label className="field">
          <span>Modality</span>
          <select value={modality} onChange={(event) => setModality(event.target.value)}>
            {modalityOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Task</span>
          <select value={task} onChange={(event) => setTask(event.target.value)}>
            {taskOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="results-summary">
        <strong>{filtered.length}</strong>
        <span>fully open releases matched</span>
      </div>

      <div className="catalog-grid">
        {filtered.map((model) => (
          <ModelCard key={model.slug} model={model} />
        ))}
      </div>
    </div>
  );
}
