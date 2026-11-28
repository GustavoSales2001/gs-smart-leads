import { CheckCircle2 } from 'lucide-react'

export function Toast({ message }: { message: string }) {
  if (!message) return null
  return <div className="toast"><CheckCircle2 size={18} /><span>{message}</span></div>
}
