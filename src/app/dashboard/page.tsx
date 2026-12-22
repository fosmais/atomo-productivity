import { T } from "@/components/i18n";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import GoogleTasksImport from "./google-tasks-import";
import SettingsCards from "./settings-cards";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import CalendarEvents from "./calendar-events";
import DueReminders from "./due-reminders";
import CloudPlans from "./cloud-plans";
import CopilotChat from "./copilot-chat";
import WhatNow from "./what-now";
import FocusMode from "./focus-mode";
import QuickCapture from "./quick-capture";
import DailyBriefing from "./daily-briefing";
import MyDay from "./my-day";
import SmartReplan from "./smart-replan";
import QuickGoals from "./quick-goals";
import BetaFeedback from "./beta-feedback";
import WeeklyIntelligence from "./weekly-intelligence";
import AvailabilityPanel from "./availability-panel";
import { LogoutButton } from "./logout-button";
import PlanningSettings from "./planning-settings";
import MfaSettings from "./mfa-settings";
import ChangePassword from "./change-password";
import GoogleCalendarSettings from "./google-calendar-settings";
import SmartSchedulingPanel from "./smart-scheduling-panel";
import AutoPilot from "./auto-pilot";
import TaskKanban from "./task-kanban";
import TaskPlanningCards from "./task-planning-cards";
import MyryraTrash from "./myryra-trash";
import PerformanceInsights from "./performance-insights";
import ProductivityScore from "./productivity-score";
import VyraHeader from "./vyra-header";
import VyraNavigation from "./vyra-navigation";
import VyraWorkspace from "./vyra-workspace";
import VyraModule from "./vyra-module";
import PlannerQuickNav from "./planner-quick-nav";
import VyraSection from "./vyra-section";
import { FeatureAccordion } from "./feature-accordion";
import MyryraFinanceStarter from "./myryra-finance-starter";
import FinancePlanning from "./finance-planning";
import FinanceInvestments from "./finance-investments";
import FinanceSubscriptions from "./finance-subscriptions";
import FinanceWorkspace from "./finance-workspace";
import HealthWorkspace from "./health-workspace";
import ThemePreferences, { DashboardThemeInitializer } from "./theme-preferences";
import MikaResolveMyDay from "./mika-resolve-my-day";
import MikaJourneyPlanner from "./mika-journey-planner";

async function DashboardContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) {
    redirect("/login");
  }

  // Use the shared server-side rule, including the existing-account exemption.
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" &&
      !(await hasCurrentLegalAcceptance(user.id))) {
    redirect("/privacy/accept");
  }

  return (
    <div
      id="dashboard-top"
      className="mx-auto w-full max-w-[1600px] space-y-6"
    >
      <DashboardThemeInitializer />
      <VyraWorkspace>
      <VyraModule id="legacy-home">
        <details className="mt-2 rounded-2xl border border-white/10 bg-slate-900/50 p-3">
          <summary className="cursor-pointer text-sm font-medium text-violet-200"><T>{"Planejamento avançado com a MIKA"}</T></summary>
          <div className="mt-3"><MikaResolveMyDay /></div>
        </details>
      </VyraModule>

        <div className="min-w-0 space-y-6">




      <VyraModule id="vyra-ai">
        <VyraSection
          id="vyra-ai"
          eyebrow="MYRYRA INTELLIGENCE"
          title="Converse com a MIKA."
          description="Sua assistente pessoal para transformar ideias em decisões e próximos passos."
        >
          <div className="min-w-0 space-y-4">
            <div className="rounded-2xl border border-violet-400/20 bg-gradient-to-br from-violet-950/40 via-slate-900/75 to-slate-950/80 p-5 sm:p-7">
              <div className="flex flex-wrap items-center gap-3">
                <img src="/myka-transparente.png" alt="MIKA" className="h-12 w-12 shrink-0 object-contain" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300"><T>{"MIKA · Assistente pessoal"}</T></p>
                  <h3 className="mt-1 text-xl font-semibold tracking-tight text-white"><T>{"Sua próxima ideia começa aqui."}</T></h3>
                </div>
              </div>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300"><T>{"Converse naturalmente sobre prioridades, compromissos e objetivos. A MIKA ajuda você a organizar o que importa."}</T></p>
            </div>
            <section className="min-w-0 rounded-2xl border border-white/15 bg-slate-900/75 p-3 sm:p-5" aria-label="Conversa com a MIKA">
              <CopilotChat />
            </section>
            <MikaJourneyPlanner />
          </div>
        </VyraSection>
      </VyraModule>
      <VyraModule id="vyra-tasks">
  <VyraSection
    id="vyra-tasks"
    eyebrow="Tarefas"
    title="Tarefas e Planejamento"
    description="Organize suas tarefas, planeje seu dia e evolua com a MIKA."
  >
    <TaskPlanningCards
      tasks={<div className="min-w-0 space-y-4">
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <FeatureAccordion id="goals" title="Metas rápidas" description="Acompanhe pequenas conquistas" userId={user.id}><QuickGoals userId={user.id} /></FeatureAccordion>
          <FeatureAccordion id="plans" title="Meus planos" description="Acompanhe seus planos" userId={user.id}><CloudPlans /></FeatureAccordion>
          <FeatureAccordion id="capture" title="Captura Inteligente" description="Transforme ideias em tarefas" userId={user.id}><QuickCapture /></FeatureAccordion>
        </div>
        <FeatureAccordion id="kanban" title="Quadro de tarefas" description="Visualize e edite tarefas por andamento" userId={user.id} defaultOpen><TaskKanban /></FeatureAccordion>
      </div>}
      today={<div id="planner-today" className="min-w-0 scroll-mt-8">
        <MyDay />
      </div>}
      intelligence={<div id="planner-intelligence" className="grid min-w-0 gap-4 scroll-mt-8 lg:grid-cols-2">
        
        <FeatureAccordion id="replan" title="Replanejamento" description="Reorganize tarefas atrasadas" userId={user.id}><SmartReplan /></FeatureAccordion>
        <div className="lg:col-span-2"><FeatureAccordion id="planning-settings" title="Preferências de planejamento" description="Horários e regras da rotina" userId={user.id}><PlanningSettings /></FeatureAccordion></div>
      </div>}
      focus={<div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <FeatureAccordion id="planning-focus" title="Modo Foco" description="Concentre-se nas suas prioridades" userId={user.id} defaultOpen><FocusMode /></FeatureAccordion>
        <FeatureAccordion id="planning-performance" title="Evolução e resultados" description="Acompanhe seu progresso" userId={user.id}><PerformanceInsights /></FeatureAccordion>
      </div>}
    />
  </VyraSection>
</VyraModule>
      <VyraModule id="vyra-calendar">
        <VyraSection
          id="vyra-calendar"
          eyebrow="MYRYRA CALENDAR"
          title="Minha agenda"
          description="Seus compromissos, tarefas e horários em um só lugar."
        >
          <div className="min-w-0 space-y-4">
            <DueReminders />
            <CalendarEvents />
            <FeatureAccordion id="availability" title="Horários livres" description="Consulte disponibilidade e períodos ocupados" userId={user.id}>
              <AvailabilityPanel />
            </FeatureAccordion>
          </div>
        </VyraSection>
      </VyraModule>
      <VyraModule id="vyra-scheduling">
<VyraSection
        id="vyra-scheduling"
        eyebrow="MYRYRA INTELLIGENCE"
        title="Seu tempo, melhor aproveitado."
        description="Descubra os melhores horários para suas tarefas com base nas prioridades, durações e compromissos da sua agenda."
      >
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <FeatureAccordion id="autopilot" title="Piloto automático" description="Encontre horários para executar tarefas" userId={user.id}><AutoPilot /></FeatureAccordion>
        <FeatureAccordion id="scheduling" title="Duração e melhores horários" description="Informe quanto tempo cada tarefa leva e veja quando fazer" userId={user.id}><SmartSchedulingPanel /></FeatureAccordion>
        </div>
      </VyraSection>
</VyraModule>
      <VyraModule id="vyra-performance">
<VyraSection
        id="vyra-performance"
        eyebrow="MYRYRA PERFORMANCE"
        title="Sua evolução em números."
        description="Acompanhe suas conquistas, identifique oportunidades de melhoria e tome decisões com base em dados reais."
      >
        <ProductivityScore />
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <FeatureAccordion id="weekly" title="Weekly Intelligence" description="Indicadores de sua semana" userId={user.id} defaultOpen><WeeklyIntelligence /></FeatureAccordion>
        <FeatureAccordion id="performance" title="Performance & Insights" description="Explore seus indicadores de produtividade" userId={user.id}><PerformanceInsights /></FeatureAccordion>
        </div>
      </VyraSection>
</VyraModule>
      <VyraModule id="vyra-finance">
        <VyraSection id="vyra-finance" eyebrow="MYRYRA FINANCE" title="Seu dinheiro, com mais clareza." description="Organize receitas e despesas sem precisar conectar um banco.">
          <FinanceWorkspace />
        </VyraSection>
      </VyraModule>
      <VyraModule id="vyra-health">
        <VyraSection id="vyra-health" eyebrow="MYRYRA SAÚDE" title="Bem-estar com a MIKA." description="Comece com seus objetivos e preferências para construir uma rotina saudável.">
          <HealthWorkspace />
        </VyraSection>
      </VyraModule>
      <VyraModule id="vyra-settings">
<VyraSection
        id="vyra-settings"
        eyebrow="MYRYRA SETTINGS"
        title="Uma experiência feita para você."
        description="Gerencie sua conta, conecte aplicativos e compartilhe sugestões."
      >
        <SettingsCards
          appearance={null}
          security={<FeatureAccordion id="mfa" title="Segurança da conta" description="Senha e autenticação em dois fatores" userId={user.id}><div className="space-y-4"><MfaSettings /><ChangePassword /><Link href="/excluir-conta" className="inline-block text-sm text-rose-200 underline"><T>{"Excluir minha conta"}</T></Link></div></FeatureAccordion>}
          integrations={<FeatureAccordion id="external-integrations" title="Google Agenda e Google Tasks" description="Conecte sua conta Google para ver seus compromissos aqui, enviar tarefas para a agenda e trazer suas listas do Google Tasks." userId={user.id}><div className="min-w-0 space-y-4"><GoogleCalendarSettings /><GoogleTasksImport /><p className="text-xs text-slate-400"><T>{"Usa Outlook ou iPhone? Assine a sua agenda MYRYRA no calendário do celular em"}</T> <a href="/dashboard#calendar-feed-title" className="underline"><T>{"Agenda › No celular"}</T></a><T>{". Ela atualiza sozinha."}</T></p></div></FeatureAccordion>}
          data={<div className="space-y-3">
            <FeatureAccordion id="trash" title="Lixeira" description="Recupere tarefas e compromissos excluídos" userId={user.id}><MyryraTrash /></FeatureAccordion>
            <FeatureAccordion id="feedback" title="Feedback" description="Sugestões e relatos sobre a plataforma" userId={user.id}><BetaFeedback /></FeatureAccordion>
          </div>}
          footer={<div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 break-all text-sm text-slate-400">Conta: {user.email}</p>
            <LogoutButton />
          </div>}
        />
      </VyraSection>
      </VyraModule>





        </div>
      </VyraWorkspace>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <main className="min-h-screen min-w-0 bg-[#070b1a] px-3 py-4 text-white sm:px-5 sm:py-6 lg:px-8 lg:pt-0 lg:pb-8">
      <Suspense
        fallback={
          <div className="mx-auto max-w-4xl text-slate-300">
            <T>{"Carregando seu painel..."}</T>
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </main>
  );
}
