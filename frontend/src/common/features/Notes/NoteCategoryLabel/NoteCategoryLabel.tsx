import Label, { type LabelTone } from '../../../components/Label/Label';
import './NoteCategoryLabel.css';

interface NoteCategoryLabelProps {
  category: string;
  label: string;
}

const tonesByCategory = new Map<string, LabelTone>([
  ['attendance', 'info'],
  ['behaviour', 'warning'],
  ['health', 'warning'],
  ['achievement', 'success'],
]);

/** Uses the shared badge palette for standard note categories. */
export default function NoteCategoryLabel({
  category,
  label,
}: NoteCategoryLabelProps) {
  const tone = tonesByCategory.get(category);
  if (tone) return <Label tone={tone}>{label}</Label>;

  return <Label className={category === 'preference' ? 'note-category preference' : 'note-category'}>{label}</Label>;
}
