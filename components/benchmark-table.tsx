import { benchmarkRows } from "@/lib/data";

export function BenchmarkTable() {
  return (
    <div className="table-shell">
      <table className="benchmark-table">
        <thead>
          <tr>
            <th>Model</th>
            <th>Organization</th>
            <th>Open score</th>
            <th>MMLU</th>
            <th>HumanEval</th>
            <th>MT-Bench</th>
            <th>Hallucination ↓</th>
          </tr>
        </thead>
        <tbody>
          {benchmarkRows.map((row) => (
            <tr key={row.model}>
              <td>{row.model}</td>
              <td>{row.organization}</td>
              <td>{row.opennessScore}</td>
              <td>{row.mmlu}</td>
              <td>{row.humaneval}</td>
              <td>{row.mtBench}</td>
              <td>{row.halluRate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
