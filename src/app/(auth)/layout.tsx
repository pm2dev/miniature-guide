export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-8 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-brand-600 text-2xl font-bold text-white">$</span>
        <div>
          <p className="text-xl font-bold leading-tight text-slate-900">Payday</p>
          <p className="text-sm text-slate-600">Give every dollar a job, one payday at a time.</p>
        </div>
      </div>
      {children}
    </main>
  );
}
