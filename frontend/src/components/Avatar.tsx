type Props = { initials: string; color: string; size?: 'small' | 'large' }

export function Avatar({ initials, color, size }: Props) {
  return <span className={`avatar avatar-${color} ${size ? `avatar-${size}` : ''}`}>{initials}</span>
}
