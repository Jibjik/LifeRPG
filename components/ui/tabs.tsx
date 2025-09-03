import * as React from "react"
import { cn } from "@/lib/utils"

type TabsContext = {
  value: string
  setValue: (v: string) => void
}
const Ctx = React.createContext<TabsContext | null>(null)

export function Tabs({ defaultValue, children }: { defaultValue: string; children: React.ReactNode }) {
  const [value, setValue] = React.useState(defaultValue)
  return <Ctx.Provider value={{ value, setValue }}><div>{children}</div></Ctx.Provider>
}

export const TabsList: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div className={cn("inline-flex h-10 items-center rounded-md bg-slate-700 p-1 text-slate-200", className)} {...props} />
)

export function TabsTrigger({ value, children }: { value: string; children: React.ReactNode }) {
  const ctx = React.useContext(Ctx)!
  const active = ctx.value === value
  return (
    <button
      onClick={() => ctx.setValue(value)}
      className={cn(
        "px-3 py-1.5 text-sm rounded-md transition",
        active ? "bg-slate-900 text-white shadow" : "hover:bg-slate-600"
      )}
    >
      {children}
    </button>
  )
}

export function TabsContent({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) {
  const ctx = React.useContext(Ctx)!
  if (ctx.value !== value) return null
  return <div className={cn(className)}>{children}</div>
}
