import { useCategories } from "../../hooks/useCategories";
import { leafOptions } from "../../utils/categoryTree";

interface Props {
  id: string;
  value: string;
  onChange: (slug: string) => void;
  invalid?: boolean;
  disabled?: boolean;
}

export default function CategoryPicker({
  id,
  value,
  onChange,
  invalid = false,
  disabled = false,
}: Props) {
  const { categories } = useCategories();
  const options = leafOptions(categories);

  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full rounded-xl border bg-bg px-4 py-3 outline-none focus:border-primary ${
        invalid ? "border-danger" : "border-line"
      }`}
    >
      <option value="">انتخاب دسته‌بندی</option>
      {options.map((o) => (
        <option key={o.slug} value={o.slug}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
