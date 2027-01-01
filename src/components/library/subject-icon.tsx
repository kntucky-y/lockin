import { Atom, BookOpen, Brain, Briefcase, Calculator, Code, Cpu, Dna, FlaskConical, Globe, HeartPulse, Landmark, Languages, Leaf, Music, Palette, Scale, Sigma, type LucideIcon } from "lucide-react";
import { icon as shared } from "@/components/ui/icon";
import { SUBJECT_ICONS, type SubjectIcon } from "@/lib/subject-icons";

const looks: Record<SubjectIcon, { label: string; Icon: LucideIcon }> = {
  "book-open": { label: "Book", Icon: BookOpen },
  calculator: { label: "Calculator", Icon: Calculator },
  sigma: { label: "Sum", Icon: Sigma },
  "flask-conical": { label: "Flask", Icon: FlaskConical },
  atom: { label: "Atom", Icon: Atom },
  dna: { label: "DNA", Icon: Dna },
  leaf: { label: "Leaf", Icon: Leaf },
  "heart-pulse": { label: "Heart", Icon: HeartPulse },
  brain: { label: "Brain", Icon: Brain },
  code: { label: "Code", Icon: Code },
  cpu: { label: "Computer chip", Icon: Cpu },
  globe: { label: "Globe", Icon: Globe },
  landmark: { label: "Landmark", Icon: Landmark },
  scale: { label: "Scales", Icon: Scale },
  languages: { label: "Languages", Icon: Languages },
  music: { label: "Music", Icon: Music },
  palette: { label: "Palette", Icon: Palette },
  briefcase: { label: "Briefcase", Icon: Briefcase },
};

export function SubjectGlyph({ icon, size = 18 }: { icon: SubjectIcon; size?: number }) {
  const { Icon } = looks[icon];
  return <Icon {...shared} size={size} />;
}

export function IconPicker({ name, defaultIcon, error }: { name: string; defaultIcon: SubjectIcon; error?: string }) {
  return (
    <fieldset role="radiogroup" aria-label="Icon" className="min-w-0">
      <legend className="mb-1 font-medium">Icon</legend>
      <div className="grid grid-cols-6 gap-1">
        {SUBJECT_ICONS.map((each) => (
          <label
            key={each}
            title={looks[each].label}
            className="relative grid h-11 cursor-pointer place-items-center rounded-control transition-colors duration-200 hover:bg-text/7 has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-text"
          >
            <input type="radio" name={name} value={each} defaultChecked={each === defaultIcon} className="sr-only" />
            <SubjectGlyph icon={each} />
            <span className="sr-only">{looks[each].label}</span>
          </label>
        ))}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </fieldset>
  );
}
