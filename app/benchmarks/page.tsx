import { BenchmarkTable } from "@/components/benchmark-table";
import { SectionHeader } from "@/components/section-header";

const benchmarkPrinciples = [
  "Pair capability metrics with openness scores",
  "Show hallucination and governance side by side",
  "Make evaluation harnesses reproducible and downloadable"
];

export default function BenchmarksPage() {
  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Leaderboard"
        title="A benchmark product that teams can actually trust"
        description="The benchmark surface is opinionated: raw scores alone are not enough for procurement or deployment."
      />

      <div className="feature-grid compact-grid">
        {benchmarkPrinciples.map((principle) => (
          <article key={principle} className="feature-card">
            <h3>{principle}</h3>
          </article>
        ))}
      </div>

      <BenchmarkTable />
    </div>
  );
}
