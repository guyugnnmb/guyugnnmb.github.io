import { PROFILE } from '../data/profile';

export function AvatarMark({ size = 64 }: { size?: number }) {
  if (PROFILE.avatarImage) {
    return <img src={PROFILE.avatarImage} alt={PROFILE.handle} width={size} height={size} />;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label={PROFILE.handle}
      role="img"
    >
      <rect width="64" height="64" rx="12" fill="var(--bg-elevated)" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="10.5"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M44 24.5C41.8 20.6 37.6 18 32.5 18C24.5 18 18 24.3 18 32C18 39.7 24.5 46 32.5 46C39.8 46 45 41.2 45.8 34H33"
        stroke="var(--accent)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="45.5" cy="24.5" r="2.5" fill="var(--text-primary)" />
    </svg>
  );
}
