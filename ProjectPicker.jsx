const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useState } from 'react';

import { Label } from '@/components/ui/label';

export default function ProjectPicker({ selected, isAdmin, onSelected }) {
  const [projects, setProjects] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    db.functions
      .invoke('nexusLedger', { action: 'projects' })
      .then((res) => setProjects(res.data?.projects || []))
      .catch((err) => setError(err.message));
  }, []);

  const choose = async (ref) => {
    if (!ref) return;
    setBusy(true);
    setError(null);
    try {
      const res = await db.functions.invoke('nexusLedger', { action: 'select', projectRef: ref });
      setProjects(res.data?.projects || projects);
      onSelected?.(res.data?.selected || ref);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setBusy(false);
    }
  };

  const current = projects.find((p) => p.ref === selected);

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label htmlFor="ledger-project" className="text-xs">Ledger project</Label>
          <p className="text-[11px] text-muted-foreground">
            {current ? current.name : 'No project pinned yet'}
          </p>
        </div>
        <select
          id="ledger-project"
          value={selected || ''}
          disabled={!isAdmin || busy}
          onChange={(event) => choose(event.target.value)}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs disabled:opacity-60"
        >
          <option value="">Automatic</option>
          {projects.map((project) => (
            <option key={project.ref} value={project.ref}>
              {project.name}
              {project.accessible ? '' : ' (paused)'}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {isAdmin
          ? 'A paused project cannot hold the ledger. Changing the project starts a new ledger: existing receipts stay in the old one.'
          : 'Only an admin can change the ledger project.'}
      </p>
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}