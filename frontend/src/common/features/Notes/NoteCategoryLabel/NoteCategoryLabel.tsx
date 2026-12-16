import Label from '../../../components/Label/Label';
import './NoteCategoryLabel.css';

interface NoteCategoryLabelProps {
  category: string;
  label: string;
}

export default function NoteCategoryLabel({
  category,
  label,
}: NoteCategoryLabelProps) {
  return <Label className={`note-category note-category--${category}`}>{label}</Label>;
}
