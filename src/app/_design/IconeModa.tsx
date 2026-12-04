import type { LucideProps } from "lucide-react";

export function IconeModa({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M13.4 1.5C8.2 1.5 5.1 5 5.1 9.2L2.1 13Q1.6 13.8 2.6 14H5V17.2Q5 19.2 7 19.2H10V22.5H19V15.2Q21 12 21 8.8C21 4.5 17.9 1.5 13.4 1.5ZM7.2 9.2H10.4V10.9H7.2ZM8 13.4L13.4 12L16.8 8.6L18.4 10.2L14.6 14L8 15.7ZM11.3 17.2L15 16.2L16.8 14.4V17.3L15.8 18.3L11.3 19.5Z" />
  </svg>;
}
