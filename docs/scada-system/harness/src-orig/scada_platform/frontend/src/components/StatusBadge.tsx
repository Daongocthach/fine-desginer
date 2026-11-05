interface Props { value: string; }
export function StatusBadge({ value }: Props) {
  return <span className={`status-badge status-${value.toLowerCase().replaceAll('_', '-')}`}>{value.replaceAll('_', ' ')}</span>;
}
