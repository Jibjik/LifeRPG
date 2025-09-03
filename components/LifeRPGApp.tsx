"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectTriggerInternal, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// -----------------------------
// Helpers & Types
// -----------------------------

function makeIcon(symbol: string) {
  return function Icon({ className = "" }: { className?: string }) {
    return (
      <span className={className} aria-hidden>
        {symbol}
      </span>
    );
  };
}

// Recurrence helpers
type RepeatKind = "none" | "daily" | "weekly" | "monthly" | "semiannual" | "annual";
const REPEAT_LABELS: Record<RepeatKind, string> = {
  none: "Aucune",
  daily: "Quotidienne",
  weekly: "Hebdomadaire",
  monthly: "Mensuelle",
  semiannual: "Semestrielle",
  annual: "Annuelle",
};

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function startOfWeek(d: Date) { const x = startOfDay(d); const day = x.getDay(); const delta = (day + 6) % 7; x.setDate(x.getDate()-delta); return x; }
function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function startOfSemiAnnual(d: Date) { const m = d.getMonth(); const hm = m < 6 ? 0 : 6; return new Date(d.getFullYear(), hm, 1); }
function startOfYear(d: Date) { return new Date(d.getFullYear(), 0, 1); }
function periodStart(d: Date, r: RepeatKind) {
  switch (r) {
    case "daily": return startOfDay(d);
    case "weekly": return startOfWeek(d);
    case "monthly": return startOfMonth(d);
    case "semiannual": return startOfSemiAnnual(d);
    case "annual": return startOfYear(d);
    default: return startOfDay(d);
  }
}
function isQuestDue(q: any, now = new Date()) {
  if (!q.repeat || q.repeat === "none") return true;
  const pStart = periodStart(now, q.repeat as RepeatKind).getTime();
  if (!q.lastDone) return true;
  return q.lastDone < pStart;
}
function isConsumableDue(item: any, now = new Date()) {
  if (!item.repeat || item.repeat === "none") return true;
  const pStart = periodStart(now, item.repeat as RepeatKind).getTime();
  if (!item.lastConsumed) return true;
  return item.lastConsumed < pStart;
}

const DEFAULT_QUESTS = [
  { id: crypto.randomUUID(), title: "30 min sport", type: "daily", xp: 25, gold: 15, stat: "health", repeat: "daily" as RepeatKind },
  { id: crypto.randomUUID(), title: "2h Projet Focus", type: "main", xp: 60, gold: 40, stat: "discipline", repeat: "weekly" as RepeatKind },
  { id: crypto.randomUUID(), title: "Lecture 20 min", type: "secondary", xp: 20, gold: 10, stat: "knowledge", repeat: "daily" as RepeatKind },
];

const STAT_META: Record<string, { label: string; icon: React.FC<{ className?: string }> }> = {
  health: { label: "Santé", icon: makeIcon("🏋️") },
  discipline: { label: "Discipline", icon: makeIcon("🛡️") },
  wealth: { label: "Finance", icon: makeIcon("💹") },
  knowledge: { label: "Savoir", icon: makeIcon("📚") },
  social: { label: "Social", icon: makeIcon("👥") },
};

const AVATAR_META: Record<string, { label: string; icon: React.FC<{ className?: string }> }> = {
  warrior: { label: "Guerrier", icon: makeIcon("⚔️") },
  mage: { label: "Stratège", icon: makeIcon("🧠") },
  runner: { label: "Athlète", icon: makeIcon("⚡") },
};

const LEVEL_XP = (lvl: number) => 100 + (lvl - 1) * 150;
const LEVEL_UP_GOLD_BONUS = 50;
const COMBO_STEP = 0.1; // +10% par palier
const COMBO_MAX_MULT = 2.0; // x2 max

// -----------------------------
// Local storage hook (SSR-safe)
// -----------------------------
function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try { if (typeof window !== "undefined") { const raw = localStorage.getItem(key); if (raw != null) setValue(JSON.parse(raw) as T); } } catch {}
  }, [key]);
  useEffect(() => {
    try { if (typeof window !== "undefined") { localStorage.setItem(key, JSON.stringify(value)); } } catch {}
  }, [key, value]);
  return [value, setValue] as const;
}

function clamp(n: number, min = 0, max = 100) { return Math.max(min, Math.min(max, n)); }

// -----------------------------
// Main Component
// -----------------------------

export default function LifeRPGApp() {
  const [openSettings, setOpenSettings] = useState(false);
  const [levelUpQueue, setLevelUpQueue] = useState<number[]>([]);
  const [showLevelUp, setShowLevelUp] = useState<number | null>(null);

  const [profile, setProfile] = useLocalStorage("liferpg_profile", {
    name: "Moi",
    avatar: "warrior",
    level: 1,
    xp: 0,
    gold: 0,
    stats: { health: 10, discipline: 10, wealth: 10, knowledge: 10, social: 10 },
    streak: 0,
    lastCheck: 0,
    combo: 0,
    comboUpdatedAt: 0,
  });

  const [quests, setQuests] = useLocalStorage("liferpg_quests", DEFAULT_QUESTS);
  const [shop, setShop] = useLocalStorage("liferpg_shop", [
    { id: crypto.randomUUID(), title: "1 épisode Netflix", cost: 80, repeat: "weekly" as RepeatKind },
    { id: crypto.randomUUID(), title: "Resto / Pizza", cost: 220, repeat: "monthly" as RepeatKind },
    { id: crypto.randomUUID(), title: "Weekend détente", cost: 1200, repeat: "annual" as RepeatKind },
  ]);
  const [inventory, setInventory] = useLocalStorage("liferpg_inventory", [] as any[]);

  // Série (streak) + combo (daily login)
  useEffect(() => {
    const today = new Date(); today.setHours(0,0,0,0);
    const last = profile.lastCheck ? new Date(profile.lastCheck) : null;
    if (!last || last < today) {
      const yday = new Date(today); yday.setDate(today.getDate() - 1);
      const wasYesterday = !!last && last >= yday && last < today;
      setProfile((p) => {
        const cap = Math.floor((COMBO_MAX_MULT - 1) / COMBO_STEP);
        const nextCombo = wasYesterday ? Math.min((p.combo || 0) + 1, cap) : 0;
        return { ...p, streak: wasYesterday ? p.streak + 1 : 1, lastCheck: Date.now(), combo: nextCombo, comboUpdatedAt: Date.now() };
      });
      if (wasYesterday) {
        try { playStreakUpSound(); } catch {}
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const xpForNext = useMemo(() => LEVEL_XP(profile.level), [profile.level]);
  const xpProgress = useMemo(() => clamp((profile.xp / xpForNext) * 100), [profile.xp, xpForNext]);
  const comboMult = useMemo(() => Math.min(1 + (profile.combo || 0) * COMBO_STEP, COMBO_MAX_MULT), [profile.combo]);

  // Gérer l'affichage séquentiel des célébrations
  useEffect(() => {
    if (showLevelUp === null && levelUpQueue.length > 0) {
      const lvl = levelUpQueue[0];
      setShowLevelUp(lvl);
      const t = setTimeout(() => { setShowLevelUp(null); setLevelUpQueue((q) => q.slice(1)); }, 1600);
      return () => clearTimeout(t);
    }
  }, [levelUpQueue, showLevelUp]);

  function addXP(amount: number) {
    const levels: number[] = [];
    setProfile((p) => {
      const comboMul = Math.min(1 + (p.combo || 0) * COMBO_STEP, COMBO_MAX_MULT);
      const effective = Math.round(amount * comboMul);
      let { xp, level } = p;
      let gold = p.gold;
      xp += effective;
      while (xp >= LEVEL_XP(level)) {
        xp -= LEVEL_XP(level);
        level += 1;
        gold += LEVEL_UP_GOLD_BONUS;
        levels.push(level);
      }
      return { ...p, xp, level, gold };
    });
    if (levels.length) setLevelUpQueue((q) => [...q, ...levels]);
  }
      return { ...p, xp, level, gold };
    });
    if (levels.length) setLevelUpQueue((q) => [...q, ...levels]);
  }

  function addGold(amount: number) { setProfile((p) => ({ ...p, gold: Math.max(0, p.gold + amount) })); }
  function addStat(stat: keyof typeof profile.stats, amount: number) { setProfile((p) => ({ ...p, stats: { ...p.stats, [stat]: clamp(p.stats[stat] + amount, 0, 100) } })); }

  function completeQuest(q: any) {
    addXP(q.xp); addGold(q.gold); if (q.stat) addStat(q.stat as any, 1);
    setQuests((arr: any[]) => {
      if (!q.repeat || q.repeat === "none") return arr.filter((it) => it.id !== q.id);
      return arr.map((it) => (it.id === q.id ? { ...it, lastDone: Date.now() } : it));
    });
  }

  function playStreakUpSound() {
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain(); master.gain.value = 0.12; master.connect(ctx.destination);
      const seq = [392, 523.25, 659.25]; // G4, C5, E5
      const now = ctx.currentTime;
      seq.forEach((f, i) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(master);
        const t = now + i * 0.12; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.28, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.start(t); o.stop(t + 0.25);
      });
      setTimeout(() => ctx.close(), 900);
    } catch {}
  }
  function playCoinJingle() {
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.18;
      master.connect(ctx.destination);
      const seq = [880, 1318.5, 1760]; // A5, E6, A6
      const now = ctx.currentTime;
      seq.forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(g);
        g.connect(master);
        const t = now + i * 0.09;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.35, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.start(t);
        o.stop(t + 0.2);
      });
      setTimeout(() => ctx.close(), 1000);
    } catch {}
  }
  function playConsumeSound() {
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.14;
      master.connect(ctx.destination);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.connect(g);
      g.connect(master);
      const now = ctx.currentTime;
      // petit "blip" descendant
      o.frequency.setValueAtTime(880, now);
      o.frequency.exponentialRampToValueAtTime(440, now + 0.18);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.35, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      o.start(now);
      o.stop(now + 0.22);
      setTimeout(() => ctx.close(), 600);
    } catch {}
  }

  function buyReward(item: any) {
    if (profile.gold < item.cost) return;
    addGold(-item.cost);
    addStat("discipline", 0.5 as any);
    // Son pièce
    playCoinJingle();
    // Ajouter à l'inventaire
    setInventory((arr: any[]) => [
      ...arr,
      { id: crypto.randomUUID(), shopId: item.id, title: item.title, repeat: item.repeat || "none", lastConsumed: 0, purchasedAt: Date.now() },
    ]);
  }

  function consumeInventory(item: any) {
    playConsumeSound();
    setInventory((arr: any[]) => {
      if (!item.repeat || item.repeat === "none") {
        return arr.filter((it) => it.id !== item.id);
      }
      return arr.map((it) => (it.id === item.id ? { ...it, lastConsumed: Date.now() } : it));
    });
  }

  function applyPenalty() {
    setProfile((p) => ({ ...p, xp: Math.max(0, p.xp - 10), gold: Math.max(0, p.gold - 10), stats: { ...p.stats, discipline: clamp(p.stats.discipline - 1, 0, 100) } }));
  }

  function resetAll() {
    if (!confirm("Réinitialiser toutes les données ?")) return;
    localStorage.removeItem("liferpg_profile"); localStorage.removeItem("liferpg_quests"); localStorage.removeItem("liferpg_shop"); localStorage.removeItem("liferpg_inventory");
    window.location.reload();
  }

  const AvatarIcon = (AVATAR_META as any)[profile.avatar]?.icon || AVATAR_META["warrior"].icon;
  const dueQuests = useMemo(() => (quests as any[]).filter((q) => isQuestDue(q)), [quests]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 text-slate-100 p-4 sm:p-8">
      <div className="max-w-6xl mx-auto grid gap-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-slate-700/60 shadow-lg">
              <AvatarIcon className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">LifeRPG</h1>
              <p className="text-sm text-slate-300">Ton tableau de bord gamifié</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="bg-emerald-600/80">Série {profile.streak} 🔥</Badge>
            <Button variant="outline" onClick={() => setOpenSettings(true)}>Paramètres</Button>
            <Button variant="secondary" onClick={resetAll}>Reset</Button>
          </div>
        </div>

        {/* Top Row */}
        <div className="grid md:grid-cols-3 gap-6">
          <Card className="bg-slate-800/60 backdrop-blur">
            <CardHeader className="flex items-center justify-between">
              <CardTitle>Profil</CardTitle>
              <div className="flex items-center gap-1">
                <img src="/coin.png" alt="Or" className="w-6 h-6" />
                <span className="font-bold">{Math.floor(profile.gold)}</span>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <AvatarIcon className="w-10 h-10" />
                <Input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="bg-slate-900/60 border-slate-700" />
              </div>

              <div className="flex items-center gap-3">
                <Select value={profile.avatar} onValueChange={(v) => setProfile({ ...profile, avatar: v })}>
                  <SelectTrigger className="bg-slate-900/60 border-slate-700 w-full"><SelectValue placeholder="Classe" /></SelectTrigger>
                  <SelectTriggerInternal className="bg-slate-900/60 border-slate-700 w-full" />
                  <SelectContent className="bg-slate-900 border-slate-700">
                    {Object.entries(AVATAR_META).map(([k, v]) => (<SelectItem key={k} value={k}>{v.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <XpBar percent={xpProgress} />
              </div>
              <div className="mt-3 flex justify-center gap-3 text-sm flex-wrap">
                <Badge variant="secondary" className="bg-indigo-600/70">Niveau {profile.level}</Badge>
                <Badge variant="secondary" className="bg-sky-600/70">XP {Math.floor(profile.xp)}/{xpForNext}</Badge>
                <Badge className="bg-emerald-700/70">Combo x{comboMult.toFixed(1)}</Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-800/60 backdrop-blur md:col-span-2">
            <CardHeader><CardTitle>Stats</CardTitle></CardHeader>
            <CardContent className="grid sm:grid-cols-5 gap-4">
              {Object.entries(profile.stats).map(([k, v]) => {
                const Icon = (STAT_META as any)[k].icon;
                return (
                  <div key={k} className="p-3 rounded-2xl bg-slate-900/60 border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><Icon className="w-4 h-4" /><span className="text-sm">{(STAT_META as any)[k].label}</span></div>
                    <Progress value={(Number(v) / 100) * 100} className="h-2" />
                    <div className="text-xs mt-2 text-slate-300">{Math.round(Number(v))}/100</div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Malus rapide (centré sous les stats) */}
        <Card className="bg-slate-800/60 backdrop-blur max-w-md mx-auto w-full">
          <CardHeader><CardTitle>Malus rapide</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-300">Tu as scrollé 30 min, ou repoussé une tâche ? Applique un petit malus pour rester honnête.</p>
            <Button variant="destructive" onClick={applyPenalty} className="w-full">-10 XP / -10 Or / -1 Discipline</Button>
            <div className="text-xs text-slate-400">Astuce: crée aussi des quêtes "anti-procrastination" (ex: "1 session focus 25 min").</div>
          </CardContent>
        </Card>

        {/* Tabs: Quêtes / Boutique / Inventaire */}
        <Tabs defaultValue="quests" className="w-full">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="quests">Quêtes</TabsTrigger>
            <TabsTrigger value="shop">Boutique</TabsTrigger>
            <TabsTrigger value="inventory">Inventaire</TabsTrigger>
          </TabsList>
          <TabsContent value="quests" className="mt-4">
            <div className="grid md:grid-cols-3 gap-6">
              <QuestCreator onAdd={(q) => setQuests((arr) => [...arr, q])} />
              <QuestList
                quests={dueQuests as any[]}
                onComplete={(q) => completeQuest(q)}
                onDelete={(id) => setQuests((arr) => arr.filter((q: any) => q.id !== id))}
              />
            </div>
          </TabsContent>

          <TabsContent value="shop" className="mt-4">
            <div className="grid md:grid-cols-2 gap-6">
              <ShopCreator onAdd={(item) => setShop((arr) => [...arr, item])} />
              <ShopList
                items={shop as any[]}
                gold={profile.gold}
                onBuy={buyReward}
                onDelete={(id) => setShop((arr) => arr.filter((i: any) => i.id !== id))}
              />
            </div>
          </TabsContent>
          <TabsContent value="inventory" className="mt-4">
            <div className="grid gap-6">
              <InventoryList
                items={inventory as any[]}
                onConsume={consumeInventory}
                onDelete={(id) => setInventory((arr: any[]) => arr.filter((it) => it.id !== id))}
              />
            </div>
          </TabsContent>
        </Tabs>

        {/* Settings Dialog */}
        <Dialog>
          <DialogTrigger />
          <DialogContent open={openSettings} onOpenChange={setOpenSettings}>
            <DialogHeader><DialogTitle>Paramètres</DialogTitle></DialogHeader>
            <div className="space-y-4 text-sm text-slate-200">
              <p className="text-slate-400">Les quêtes et les objets d'inventaire récurrents se réaffichent automatiquement au début de chaque période (jour, semaine du lundi, mois, semestre, année).</p>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpenSettings(false)}>Fermer</Button></div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Level Up Overlay */}
        {showLevelUp !== null && (<LevelUpOverlay level={showLevelUp} onClose={() => { setShowLevelUp(null); setLevelUpQueue((q) => q.slice(1)); }} />)}

        {/* Footer */}
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex items-center gap-2">
            <Badge className="bg-teal-700/70 flex items-center gap-1"><span>🏆</span> Objectifs: crée 3 quêtes principales</Badge>
            <Badge className="bg-fuchsia-700/70">Combo hebdo: vise 5/7 jours</Badge>
          </div>
          <div className="text-xs text-slate-400">Les données sont stockées en local (localStorage). Export/Cloud arrive en v2.</div>
        </div>
      </div>
    </div>
  );
}

// -----------------------------
// Subcomponents
// -----------------------------

function QuestCreator({ onAdd }: { onAdd: (q: any) => void }) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState("daily");
  const [xp, setXp] = useState(20);
  const [gold, setGold] = useState(10);
  const [stat, setStat] = useState<"health" | "discipline" | "wealth" | "knowledge" | "social">("discipline");
  const [repeat, setRepeat] = useState<RepeatKind>("daily");

  function add() {
    if (!title.trim()) return;
    onAdd({ id: crypto.randomUUID(), title: title.trim(), type, xp: Number(xp), gold: Number(gold), stat, repeat, lastDone: 0 });
    setTitle("");
  }

  return (
    <Card className="bg-slate-800/60 backdrop-blur">
      <CardHeader><CardTitle>Créer une quête</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre de la quête" className="bg-slate-900/60 border-slate-700" />
        <div className="grid grid-cols-3 gap-2">
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="bg-slate-900/60 border-slate-700"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectTriggerInternal className="bg-slate-900/60 border-slate-700" />
            <SelectContent className="bg-slate-900 border-slate-700">
              <SelectItem value="main">Principale</SelectItem>
              <SelectItem value="secondary">Secondaire</SelectItem>
              <SelectItem value="daily">Quotidienne</SelectItem>
            </SelectContent>
          </Select>
          <Input type="number" value={xp} onChange={(e) => setXp(Number(e.target.value))} placeholder="XP" className="bg-slate-900/60 border-slate-700" />
          <Input type="number" value={gold} onChange={(e) => setGold(Number(e.target.value))} placeholder="Or" className="bg-slate-900/60 border-slate-700" />
        </div>
        <Select value={stat} onValueChange={(v) => setStat(v as any)}>
          <SelectTrigger className="bg-slate-900/60 border-slate-700"><SelectValue placeholder="Stat" /></SelectTrigger>
          <SelectTriggerInternal className="bg-slate-900/60 border-slate-700" />
          <SelectContent className="bg-slate-900 border-slate-700">
            <SelectItem value="health">Santé</SelectItem>
            <SelectItem value="discipline">Discipline</SelectItem>
            <SelectItem value="wealth">Finance</SelectItem>
            <SelectItem value="knowledge">Savoir</SelectItem>
            <SelectItem value="social">Social</SelectItem>
          </SelectContent>
        </Select>
        <Select value={repeat} onValueChange={(v) => setRepeat(v as RepeatKind)}>
          <SelectTrigger className="bg-slate-900/60 border-slate-700"><SelectValue placeholder="Fréquence" /></SelectTrigger>
          <SelectTriggerInternal className="bg-slate-900/60 border-slate-700" />
          <SelectContent className="bg-slate-900 border-slate-700">
            <SelectItem value="none">Aucune</SelectItem>
            <SelectItem value="daily">Quotidienne</SelectItem>
            <SelectItem value="weekly">Hebdomadaire</SelectItem>
            <SelectItem value="monthly">Mensuelle</SelectItem>
            <SelectItem value="semiannual">Semestrielle</SelectItem>
            <SelectItem value="annual">Annuelle</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={add} className="w-full"><span className="mr-2">➕</span>Ajouter</Button>
      </CardContent>
    </Card>
  );
}

function QuestList({ quests, onComplete, onDelete }: { quests: any[]; onComplete: (q: any) => void; onDelete: (id: string) => void }) {
  return (
    <Card className="bg-slate-800/60 backdrop-blur md:col-span-2">
      <CardHeader><CardTitle>Mes quêtes</CardTitle></CardHeader>
      <CardContent className="grid gap-3">
        {quests.length === 0 && <div className="text-sm text-slate-300">Aucune quête due pour l'instant. Reviens plus tard ou ajoute-en une 👈</div>}
        {quests.map((q) => (
          <div key={q.id} className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/60 border border-slate-700">
            <div className="space-y-1">
              <div className="font-medium">{q.title}</div>
              <div className="text-xs text-slate-300 flex gap-3 flex-wrap">
                <span>Type: <Badge variant="secondary" className="bg-slate-700/80 capitalize">{q.type}</Badge></span>
                <span>XP: <Badge variant="secondary" className="bg-indigo-700/70">{q.xp}</Badge></span>
                <span>Or: <Badge variant="secondary" className="bg-yellow-700/70">{q.gold}</Badge></span>
                {q.repeat && q.repeat !== "none" && (<span>Fréquence: <Badge variant="secondary" className="bg-slate-700/80">{REPEAT_LABELS[q.repeat as RepeatKind]}</Badge></span>)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => onComplete(q)}><span className="mr-1">✅</span>Valider</Button>
              <Button size="sm" variant="destructive" onClick={() => onDelete(q.id)}><span>🗑️</span></Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ShopCreator({ onAdd }: { onAdd: (item: any) => void }) {
  const [title, setTitle] = useState("");
  const [cost, setCost] = useState(100);
  const [repeat, setRepeat] = useState<RepeatKind>("none");

  function add() {
    if (!title.trim()) return;
    onAdd({ id: crypto.randomUUID(), title: title.trim(), cost: Number(cost), repeat });
    setTitle("");
  }

  return (
    <Card className="bg-slate-800/60 backdrop-blur">
      <CardHeader><CardTitle>Créer une récompense</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: 1h Netflix" className="bg-slate-900/60 border-slate-700" />
        <div className="grid grid-cols-2 gap-2">
          <Input type="number" value={cost} onChange={(e) => setCost(Number(e.target.value))} placeholder="Coût en or" className="bg-slate-900/60 border-slate-700" />
          <Select value={repeat} onValueChange={(v) => setRepeat(v as RepeatKind)}>
            <SelectTrigger className="bg-slate-900/60 border-slate-700"><SelectValue placeholder="Renouvellement" /></SelectTrigger>
            <SelectTriggerInternal className="bg-slate-900/60 border-slate-700" />
            <SelectContent className="bg-slate-900 border-slate-700">
              <SelectItem value="none">Aucun</SelectItem>
              <SelectItem value="daily">Quotidien</SelectItem>
              <SelectItem value="weekly">Hebdo</SelectItem>
              <SelectItem value="monthly">Mensuel</SelectItem>
              <SelectItem value="semiannual">Semestriel</SelectItem>
              <SelectItem value="annual">Annuel</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={add} className="w-full"><span className="mr-2">➕</span>Ajouter</Button>
      </CardContent>
    </Card>
  );
}

function ShopList({ items, gold, onBuy, onDelete }: { items: any[]; gold: number; onBuy: (it: any) => void; onDelete: (id: string) => void }) {
  return (
    <Card className="bg-slate-800/60 backdrop-blur">
      <CardHeader><CardTitle>Boutique</CardTitle></CardHeader>
      <CardContent className="grid gap-3">
        {items.length === 0 && <div className="text-sm text-slate-300">Aucune récompense. Ajoute la première à gauche 👈</div>}
        {items.map((it) => (
          <div key={it.id} className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/60 border border-slate-700">
            <div>
              <div className="font-medium">{it.title}</div>
              <div className="text-xs text-slate-300 flex gap-3 flex-wrap">
                <span>Coût: <Badge variant="secondary" className="bg-yellow-700/70">{it.cost} or</Badge></span>
                {it.repeat && it.repeat !== 'none' && (<span>Renouvellement: <Badge variant="secondary" className="bg-slate-700/80">{REPEAT_LABELS[it.repeat as RepeatKind]}</Badge></span>)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={gold < it.cost} onClick={() => onBuy(it)}>
                <span className="inline-block mr-1">💸</span>Acheter</Button>
              <Button size="sm" variant="destructive" onClick={() => onDelete(it.id)}><span>🗑️</span></Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function InventoryList({ items, onConsume, onDelete }: { items: any[]; onConsume: (it: any) => void; onDelete: (id: string) => void }) {
  const rows = items.map((it) => ({ ...it, due: isConsumableDue(it), label: REPEAT_LABELS[(it.repeat || 'none') as RepeatKind] }));
  return (
    <Card className="bg-slate-800/60 backdrop-blur">
      <CardHeader><CardTitle>Inventaire</CardTitle></CardHeader>
      <CardContent className="grid gap-3">
        {rows.length === 0 && <div className="text-sm text-slate-300">Rien dans l’inventaire pour l’instant.</div>}
        {rows.map((it) => (
          <div key={it.id} className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/60 border border-slate-700">
            <div className="space-y-1">
              <div className="font-medium">{it.title}</div>
              <div className="text-xs text-slate-300 flex gap-3 flex-wrap">
                <span>Fréquence: <Badge variant="secondary" className="bg-slate-700/80">{it.label}</Badge></span>
                {it.lastConsumed ? (
                  <span>Dernière conso: <Badge variant="secondary" className="bg-slate-700/80">{new Date(it.lastConsumed).toLocaleDateString()}</Badge></span>
                ) : (
                  <span>Jamais consommé</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={!it.due} onClick={() => onConsume(it)}>{it.due ? 'Consommer' : 'Indisponible'}</Button>
              <Button size="sm" variant="destructive" onClick={() => onDelete(it.id)}><span>🗑️</span></Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// -----------------------------
// XP Progress Bar (animated)
// -----------------------------
function XpBar({ percent }: { percent: number }) {
  const [display, setDisplay] = React.useState(percent);
  const prevRef = React.useRef(percent);
  React.useEffect(() => {
    const start = prevRef.current; const end = percent; const duration = 600; const t0 = performance.now();
    function ease(t: number) { return t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2)/2; }
    function tick(now: number) { const p = Math.min(1, (now - t0)/duration); const v = start + (end - start)*ease(p); setDisplay(v); if (p < 1) requestAnimationFrame(tick); }
    requestAnimationFrame(tick); prevRef.current = percent;
  }, [percent]);
  return (
    <div className="h-3 w-full rounded-full bg-slate-700/60 overflow-hidden">
      <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-indigo-600" style={{ width: `${Math.max(0, Math.min(100, display))}%` }} />
    </div>
  );
}

// -----------------------------
// Level Up Overlay (confetti + pop)
// -----------------------------
function LevelUpOverlay({ level, onClose }: { level: number; onClose: () => void }) {
  React.useEffect(() => {
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext; const ctx = new AudioCtx();
      const master = ctx.createGain(); master.gain.value = 0.15; master.connect(ctx.destination);
      const notes = [523.25, 659.25, 783.99, 1046.5]; const now = ctx.currentTime;
      notes.forEach((f, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(master); const t = now + i*0.12; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.4, t+0.03); g.gain.exponentialRampToValueAtTime(0.001, t+0.22); o.start(t); o.stop(t+0.24); });
      setTimeout(() => ctx.close(), 1200);
    } catch {}
  }, [level]);

  const confetti = React.useMemo(() => {
    const arr = [] as { id: number; left: number; delay: number; duration: number; emoji: string }[];
    const pool = ["✨", "⭐", "🎉", "🪙"];
    for (let i = 0; i < 28; i++) arr.push({ id: i, left: Math.random()*100, delay: Math.random()*0.2, duration: 1.2 + Math.random()*0.9, emoji: pool[i % pool.length] });
    return arr;
  }, [level]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative z-10 flex flex-col items-center gap-2 p-8 rounded-3xl border border-slate-600 bg-slate-900 shadow-2xl">
        <style>{`@keyframes pop{0%{transform:scale(.6);opacity:0}50%{transform:scale(1.05);opacity:1}100%{transform:scale(1);opacity:1}}@keyframes confetti{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}`}</style>
        <div className="text-xs text-slate-300">Niveau atteint</div>
        <div className="text-4xl font-extrabold tracking-wide" style={{ animation: "pop 600ms ease-out both" }}>NIVEAU {level} !</div>
        <div className="text-sm text-yellow-300">Récompense : +{LEVEL_UP_GOLD_BONUS} 🪙</div>
        <div className="mt-1 h-2 w-48 rounded bg-slate-700/60 overflow-hidden"><div className="h-full w-full bg-yellow-400" style={{ animation: 'fill 900ms ease-out both' }} /></div>
        <style>{`@keyframes fill{from{transform:scaleX(0);transform-origin:left}to{transform:scaleX(1);transform-origin:left}}`}</style>
        <div className="text-[11px] text-slate-400">(clic pour fermer)</div>
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {confetti.map((c) => (<span key={c.id} className="absolute text-xl" style={{ left: `${c.left}%`, top: `-5vh`, animation: `confetti ${c.duration}s linear ${c.delay}s forwards` }}>{c.emoji}</span>))}
      </div>
    </div>
  );
}
