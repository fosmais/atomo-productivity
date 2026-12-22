"use client";

import { useState } from "react";
import { centsToInput, checkEdit, type FinanceEdit } from "@/lib/finance/edit";

type Props = { name: string; cents: number; choice: string; choices: [value: string, label: string][]; choiceLabel: string; date?: string; onSave: (edit: FinanceEdit) => Promise<string>; onCancel: () => void };

/** Edits one saved finance record in place. onSave answers with an error text, or "" when the database confirmed. */
export default function FinanceEditForm({ name, cents, choice, choices, choiceLabel, date, onSave, onCancel }: Props) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const input = "mt-1 w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white [color-scheme:dark]";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const f = new FormData(event.currentTarget);
    const edit = checkEdit({ name: String(f.get("name")), amount: String(f.get("amount")), choice: String(f.get("choice")), ...(date === undefined ? {} : { date: String(f.get("date")) }) }, choices.map(c => c[0]));
    if ("error" in edit) { setError(edit.error); return; }
    setSaving(true); setError("");
    const problem = await onSave(edit); // on success the row closes and this form is gone
    if (problem) { setError(problem); setSaving(false); }
  }
  return (
    <form onSubmit={submit} className="w-full space-y-3 py-1 text-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-slate-300">Descrição<input name="name" required maxLength={100} defaultValue={name} autoFocus className={input} /></label>
        <label className="text-slate-300">Valor (R$)<input name="amount" required inputMode="decimal" defaultValue={centsToInput(cents)} className={input} /></label>
        <label className="text-slate-300">{choiceLabel}<select name="choice" defaultValue={choice} className={input}>{choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {date !== undefined && <label className="text-slate-300">Próximo vencimento<input name="date" type="date" required defaultValue={date} className={input} /></label>}
      </div>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <div className="flex gap-2"><button type="submit" disabled={saving} className="min-h-10 rounded-xl bg-violet-600 px-4 font-medium text-white disabled:opacity-50">{saving ? "Salvando..." : "Salvar"}</button><button type="button" disabled={saving} onClick={onCancel} className="min-h-10 rounded-xl border border-white/20 px-4 text-slate-200">Cancelar</button></div>
    </form>
  );
}
