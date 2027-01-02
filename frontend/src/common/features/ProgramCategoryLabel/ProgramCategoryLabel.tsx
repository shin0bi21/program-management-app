import type { ProgramCategoryReference } from '../../../../../backend/src/common/referenceData/programs/contracts/programCategoryReferenceData.schemas';
import Label from '../../components/Label/Label';
import './ProgramCategoryLabel.css';

interface ProgramCategoryLabelProps {
  category: ProgramCategoryReference['id'];
  label: string;
}

/**
 * Displays a program category in its shared color.
 * @example <ProgramCategoryLabel category={task.category} label={task.categoryLabel} />
 */
export default function ProgramCategoryLabel({ category, label }: ProgramCategoryLabelProps) {
  return <Label className={`program-category-label program-category ${category}`}>{label}</Label>;
}
