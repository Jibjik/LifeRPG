import * as React from "react"
import { cn } from "@/lib/utils"

type SelectContextType = {
  value?: string
  onValueChange?: (v: string) => void
  items: { value: string; label: React.ReactNode }[]
  registerItems: (items: { value: string; label: React.ReactNode }[]) => void
}

const SelectCtx = React.createContext<SelectContextType | null>(null)

export function Select({
  value,
  onValueChange,
  children,
}: {
  value?: string
  onValueChange?: (v: string) => void
  children: React.ReactNode
}) {
  const [items, setItems] = React.useState<SelectContextType["items"]>([])
  return (
    <SelectCtx.Provider value={{ value, onValueChange, items, registerItems: setItems }}>
      <div className="w-full">{children}</div>
    </SelectCtx.Provider>
  )
}

export function SelectTrigger({ className, children }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("w-full", className)}>{children}</div>
}

export function SelectValue({ placeholder }: { placeholder?: string }) {
  // Simple display only; native <select> controls the actual value.
  return <span className="text-slate-300">{placeholder || ""}</span>
}

export function SelectContent({ children, className }: React.HTMLAttributes<HTMLDivElement>) {
  // Collect items for the native <select>
  const ctx = React.useContext<SelectContextType | null>(SelectCtx)
  const items = React.Children.toArray(children).map((child: any) => {
    if (child?.type === SelectItem) {
      return { value: child.props.value, label: child.props.children }
    }
    return null
  }).filter(Boolean) as { value: string; label: React.ReactNode }[]

  React.useEffect(() => {
    ctx?.registerItems(items)
  }, [JSON.stringify(items)])

  // Hidden; just used to register items
  return <div className={cn("hidden", className)} aria-hidden />
}

export function SelectItem({ children }: { value: string; children: React.ReactNode }) {
  return <>{children}</> // Placeholder; content harvested by SelectContent
}

export function SelectGroup({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

// Render a native select inside Trigger via this wrapper
export function SelectTriggerInternal({
  className,
}: {
  className?: string
}) {
  const ctx = React.useContext<SelectContextType | null>(SelectCtx)
  return (
    <select
      className={cn(
        "h-10 w-full rounded-md border border-slate-700 bg-slate-900 px-3 text-sm text-white",
        className
      )}
      value={ctx?.value}
      onChange={(e) => ctx?.onValueChange?.(e.target.value)}
    >
      {ctx?.items.map((it) => (
        <option key={it.value} value={it.value}>
          {typeof it.label === "string" ? it.label : (/* fallback */ String(it.value))}
        </option>
      ))}
    </select>
  )
}
