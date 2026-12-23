import { RehearsalBanner } from '@/components/rehearsal-banner'
export default function DisplayLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<RehearsalBanner /></>
}
