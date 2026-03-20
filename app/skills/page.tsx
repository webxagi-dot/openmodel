import { SectionHeader } from "@/components/section-header";
import { SkillExplorer } from "@/components/skill-explorer";
import { listPublishedSkills } from "@/lib/skill-resources";

export const revalidate = 300;

export default async function SkillsPage() {
  const skills = await listPublishedSkills();
  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Skills"
        title="Open skills for building, evaluating, and governing AI in public"
        description="Publish reusable skills with source code, example fixtures, transparent contracts, and portable outputs so the community can inspect and extend every workflow."
      />
      <SkillExplorer skills={skills} />
    </div>
  );
}
