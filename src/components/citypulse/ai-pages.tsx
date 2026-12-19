import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ScanLine, Info, Sparkles, Send, ChartNoAxesCombined, Wrench, MapPin, ShieldCheck, ArrowRight, BrainCircuit, RotateCcw, Bot } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageHeading } from './shared';
import { useCity } from './store';
import { supabase } from '@/lib/supabase';
import { buildLocalCivicAssistantReply, getRoleAssistantSuggestions, type AssistantSuggestion } from '@/lib/citypulse/model';

type AIAnalysis = {
  id: string;
  issue_id: string;
  suggested_category: string | null;
  suggested_severity: string | null;
  suggested_department_id?: string | null;
  reviewed_category?: string | null;
  reviewed_severity?: string | null;
  reviewed_department_id?: string | null;
  reviewer_feedback?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  confidence: number | null;
  rationale: string | null;
  status: string;
  model: string;
  created_at: string;
  prompt_version?: string;
};

const categoryLabels: Record<string, string> = {
  pothole: 'Pothole', road_damage: 'Road damage', waste: 'Waste accumulation',
  streetlight: 'Streetlight failure', water_leakage: 'Water leakage', drainage: 'Drainage',
  road_obstruction: 'Road obstruction', other: 'Other / unclear',
};
const severityLabels: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
const staffRoles = ['field_inspector', 'department_admin', 'city_admin'];

export function DetectionPage() {
  const { issues, profile, configured } = useCity();
  const [selectedIssueId, setSelectedIssueId] = useState('');
  const [consent, setConsent] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AIAnalysis | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<AIAnalysis[]>([]);
  const [department, setDepartment] = useState('');
  const [departmentOptions, setDepartmentOptions] = useState<{id:string;name:string}[]>([]);
  const [reviewCategory, setReviewCategory] = useState('');
  const [reviewSeverity, setReviewSeverity] = useState('');
  const [reviewDepartment, setReviewDepartment] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [imageAnalyzing, setImageAnalyzing] = useState(false);
  const isStaff = staffRoles.includes(profile?.role ?? '');
  const eligibleIssues = useMemo(() => issues.filter((issue) => issue.dbId && ['Reported', 'Under Review'].includes(issue.status)), [issues]);
  const selectedIssue = eligibleIssues.find((issue) => issue.dbId === selectedIssueId);

  useEffect(() => {
    if (!selectedIssueId && eligibleIssues[0]?.dbId) setSelectedIssueId(eligibleIssues[0].dbId);
  }, [eligibleIssues, selectedIssueId]);

  useEffect(() => {
    let active = true;
    setAnalysis(null);
    setAnalysisHistory([]);
    setDepartment('');
    setHistoryError('');
    if (!supabase || !selectedIssueId || !isStaff) return () => { active = false; };
    void supabase.from('departments').select('id,name').eq('is_active', true).order('name')
      .then(({data}) => { if (active && data) setDepartmentOptions(data as {id:string;name:string}[]); });
    void supabase.from('issue_ai_analyses')
      .select('id,issue_id,suggested_category,suggested_severity,suggested_department_id,reviewed_category,reviewed_severity,reviewed_department_id,reviewer_feedback,reviewed_by,reviewed_at,confidence,rationale,status,model,created_at,prompt_version')
      .eq('issue_id', selectedIssueId)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) { setHistoryError('AI analysis history is not available yet. Apply the Phase 2C.2 database migration first.'); return; }
        if (data?.length) {
          const rows = data as AIAnalysis[];
          const row = rows[0];
          setAnalysisHistory(rows);
          setAnalysis(row);
          setReviewCategory(row.reviewed_category ?? row.suggested_category ?? '');
          setReviewSeverity(row.reviewed_severity ?? row.suggested_severity ?? '');
          setReviewDepartment(row.reviewed_department_id ?? row.suggested_department_id ?? '');
          setReviewFeedback(row.reviewer_feedback ?? '');
          if (row.reviewed_by) {
            const { data: reviewer } = await supabase.from('profiles').select('full_name').eq('id', row.reviewed_by).maybeSingle();
            if (active) setReviewerName(reviewer?.full_name ?? 'Authorized staff member');
          } else if (active) setReviewerName('');
          const { data: dept } = await supabase.from('departments').select('name').eq('id', row.suggested_department_id ?? '').maybeSingle();
          if (active && dept?.name) setDepartment(dept.name);
        }
      });
    return () => { active = false; };
  }, [selectedIssueId, isStaff]);

  async function runClassification() {
    if (!supabase || !configured) { toast.error('Supabase is not configured.'); return; }
    if (!isStaff) { toast.error('Only authorized city staff can run AI classification.'); return; }
    if (!selectedIssueId) { toast.error('Select a report first.'); return; }
    if (!consent) { toast.error('Confirm the AI data-use notice before continuing.'); return; }
    setAnalyzing(true);
    setHistoryError('');
    try {
      const { data, error } = await supabase.functions.invoke('citypulse-classify-issue', { body: { issueId: selectedIssueId } });
      if (error) {
        let message = error.message || 'AI service request failed.';
        const context = (error as any).context;
        if (context instanceof Response) {
          try { const payload = await context.clone().json(); message = payload.error || message; } catch { /* keep SDK message */ }
        }
        throw new Error(message);
      }
      if (!data?.analysis) throw new Error(data?.error || 'The AI service returned an invalid response.');
      setAnalysis(data.analysis as AIAnalysis);
      setAnalysisHistory((current) => [data.analysis as AIAnalysis, ...current.filter((item) => item.id !== data.analysis.id)]);
      setDepartment(data.suggestedDepartment ?? '');
      setReviewCategory(data.analysis.suggested_category ?? '');
      setReviewSeverity(data.analysis.suggested_severity ?? '');
      setReviewDepartment(data.analysis.suggested_department_id ?? '');
      setReviewFeedback('');
      setReviewerName('');
      toast.success('AI suggestion generated. Human review is still required.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI classification failed.';
      const friendly: Record<string, string> = {
        gemini_secret_not_configured: 'Gemini API key is not configured in Supabase Edge Function secrets.',
        user_hourly_ai_limit_reached: 'Free-use safety limit reached: maximum 5 analyses per staff member per hour.',
        provider_quota_exceeded: 'Gemini free-tier quota reached. No paid fallback was attempted.',
        provider_auth_error: 'Gemini rejected the API key. Check the Edge Function secret.',
        provider_timeout: 'Gemini took too long to respond. Please try again later.',
        model_not_allowed_for_free_tier_mode: 'The configured model is not on the free-tier allowlist.',
        staff_role_required: 'This feature is restricted to Field Inspectors and Department/City Administrators.',
        issue_not_eligible_for_ai_review: 'Only reports in Reported or Under Review status can be analyzed.',
        recent_analysis_already_exists: 'A recent analysis already exists for this report. Review it before requesting another.',
      };
      toast.error(friendly[message] ?? message);
      setHistoryError(friendly[message] ?? message);
    } finally {
      setAnalyzing(false);
    }
  }


  async function runImageAnalysis() {
    if (!supabase || !configured) { toast.error('Supabase is not configured.'); return; }
    if (!isStaff) { toast.error('Only authorized city staff can run image analysis.'); return; }
    if (!selectedIssueId || !selectedIssue?.photo) { toast.error('Select a report that has an uploaded photograph.'); return; }
    if (!consent) { toast.error('Confirm the AI data-use notice before continuing.'); return; }
    setImageAnalyzing(true);
    setHistoryError('');
    try {
      const { data, error } = await supabase.functions.invoke('citypulse-analyze-issue-image', { body: { issueId: selectedIssueId } });
      if (error) {
        let message = error.message || 'Image analysis request failed.';
        const context = (error as any).context;
        if (context instanceof Response) {
          try { const payload = await context.clone().json(); message = payload.error || message; } catch { /* retain SDK message */ }
        }
        throw new Error(message);
      }
      if (!data?.analysis) throw new Error(data?.error || 'The image analysis service returned an invalid response.');
      const result = data.analysis as AIAnalysis;
      setAnalysis(result);
      setAnalysisHistory((current) => [result, ...current.filter((item) => item.id !== result.id)]);
      setDepartment(data.suggestedDepartment ?? '');
      setReviewCategory(result.suggested_category ?? '');
      setReviewSeverity(result.suggested_severity ?? '');
      setReviewDepartment(result.suggested_department_id ?? '');
      setReviewFeedback('');
      setReviewerName('');
      toast.success('Image-based AI suggestion generated. Human review is still required.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Image analysis failed.';
      const friendly: Record<string, string> = {
        report_image_not_found: 'This report has no uploaded report photograph.',
        report_image_not_accessible: 'The report photograph could not be accessed under your permissions.',
        image_size_not_supported: 'The stored image is empty or larger than the 8 MB AI analysis limit.',
        image_type_not_supported: 'Only JPEG, PNG and WebP images are supported.',
        provider_quota_exceeded: 'Gemini free-tier quota reached. No paid fallback was attempted.',
        provider_auth_error: 'Gemini rejected the API key. Check the Supabase Edge Function secret.',
        provider_timeout: 'Gemini took too long to analyze this image. Please try later.',
        user_hourly_ai_limit_reached: 'Free-use safety limit reached: maximum 5 AI attempts per staff member per hour across text and image analysis.',
        recent_analysis_already_exists: 'A recent AI analysis already exists for this report. Review it before requesting another.',
        staff_role_required: 'This feature is restricted to Field Inspectors and Department/City Administrators.',
      };
      toast.error(friendly[message] ?? message);
      setHistoryError(friendly[message] ?? message);
    } finally {
      setImageAnalyzing(false);
    }
  }


  async function submitHumanReview(decision: 'accepted' | 'rejected') {
    if (!supabase || !analysis || !isStaff) return;
    if (decision === 'accepted' && (!reviewCategory || !reviewSeverity || !reviewDepartment)) {
      toast.error('Choose a category, severity and department recommendation before accepting.');
      return;
    }
    setReviewing(true);
    try {
      const { data, error } = await supabase.rpc('review_citypulse_ai_analysis', {
        p_analysis_id: analysis.id,
        p_decision: decision,
        p_reviewed_category: decision === 'accepted' ? reviewCategory : null,
        p_reviewed_severity: decision === 'accepted' ? reviewSeverity : null,
        p_reviewed_department_id: decision === 'accepted' ? reviewDepartment : null,
        p_feedback: reviewFeedback.trim() || null,
      });
      if (error) throw error;
      setAnalysis(data as AIAnalysis);
      setReviewerName(profile?.full_name ?? 'Authorized staff member');
      setAnalysisHistory((current) => current.map((item) => item.id === (data as AIAnalysis).id ? data as AIAnalysis : item));
      toast.success(decision === 'accepted' ? 'AI suggestion accepted and review recorded.' : 'AI suggestion rejected and review recorded.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save the human review.';
      toast.error(message);
      setHistoryError(message);
    } finally {
      setReviewing(false);
    }
  }

  return <>
    <PageHeading title="AI infrastructure detection" description="Text and image-based infrastructure suggestions for authorized staff review.">
      <span className="connection-badge"><i/>Text + image analysis · Free-tier mode</span>
    </PageHeading>
    {!isStaff ? <div className="info-note"><ShieldCheck className="size-4 shrink-0 mt-0.5"/>AI classification is available only to Field Inspectors, Department Administrators, and City Administrators.</div> : <div className="section-layout">
      <section className="form-section">
        <div className="flex items-center gap-2 mb-3"><BrainCircuit className="size-5 text-primary"/><h2 className="mb-0">Text-based issue classification</h2></div>
        <div className="field"><label htmlFor="ai-report-select">Select a report</label><select id="ai-report-select" className="field-select w-full" value={selectedIssueId} onChange={(e) => { setSelectedIssueId(e.target.value); setConsent(false); }}>
          <option value="">Choose a pending report</option>
          {eligibleIssues.map((issue) => <option key={issue.dbId} value={issue.dbId}>{issue.id} · {issue.title} · {issue.status}</option>)}
        </select></div>
        {selectedIssue ? <div className="cp-inset-card mb-4"><strong>{selectedIssue.title}</strong><p className="text-sm text-muted-foreground mt-2">{selectedIssue.description}</p><p className="text-xs text-muted-foreground mt-2">Current human-entered category: {selectedIssue.category} · Current status: {selectedIssue.status}</p></div> : <p className="text-sm text-muted-foreground">No reports are currently eligible. A report must be in Reported or Under Review status.</p>}
        <div className="info-note mb-4"><Info className="size-4 shrink-0 mt-0.5"/>Privacy notice: Gemini free-tier content may be used by Google to improve its products. Use synthetic/demo reports only during this phase. Do not analyze reports containing names, phone numbers, addresses tied to individuals, or other sensitive personal information.</div>
        <label className="flex items-start gap-2 text-sm mb-4"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1"/><span>I understand the free-tier data-use notice and confirm this report text and attached photograph contain no sensitive personal information.</span></label>
        <Button onClick={runClassification} disabled={!selectedIssueId || !consent || analyzing || !configured}>
          <Sparkles/>{analyzing ? 'Analyzing report…' : 'Generate AI suggestion'}
        </Button>
        {historyError && <p role="alert" className="text-sm text-destructive mt-3">{historyError}</p>}
        <p className="text-xs text-muted-foreground mt-4">Safety limit: 5 successful or attempted analyses per staff account per hour. AI does not verify reports or trigger department assignment.</p>
      </section>
      <section className="panel analysis-results">
        <div className="flex items-center gap-2 mb-3"><ShieldCheck className="size-5 text-primary"/><h2>AI suggestion</h2></div>
        {analysis ? <>
          <p className="text-xs text-muted-foreground mb-4">{analysis.status === 'pending_review' ? 'Awaiting human review' : analysis.status} · {analysis.prompt_version === 'citypulse-image-classifier-v1' ? 'Image analysis' : 'Text analysis'} · {analysis.model}</p>
          {[
            ['Suggested category', categoryLabels[analysis.suggested_category ?? ''] ?? 'Unavailable'],
            ['Suggested severity', severityLabels[analysis.suggested_severity ?? ''] ?? 'Unavailable'],
            ['Suggested department', department || 'Derived from category'],
            ['Model confidence', typeof analysis.confidence === 'number' ? `${Math.round(analysis.confidence * 100)}%` : 'Unavailable'],
          ].map(([label, value]) => <div className="analysis-result" key={label}><span>{label}</span><strong className="font-medium">{value}</strong></div>)}
          <div className="mt-5"><span className="text-xs text-muted-foreground">AI rationale</span><p className="text-sm mt-1">{analysis.rationale || 'No rationale returned.'}</p></div>
          {typeof analysis.confidence === 'number' && analysis.confidence < 0.65 && <p className="info-note mt-4">Low confidence. Treat this as an uncertain suggestion and inspect the report carefully.</p>}
          {analysis.status === 'pending_review' ? <div className="border-t mt-5 pt-5">
            <h3 className="font-semibold mb-2">Human review decision</h3>
            <p className="text-xs text-muted-foreground mb-4">Review or correct the AI recommendation. This decision is recorded separately and does not verify the report or assign it to a department.</p>
            <div className="field"><label htmlFor="review-category">Reviewed category</label><select id="review-category" className="field-select w-full" value={reviewCategory} onChange={e=>setReviewCategory(e.target.value)}>{Object.entries(categoryLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
            <div className="field"><label htmlFor="review-severity">Reviewed severity</label><select id="review-severity" className="field-select w-full" value={reviewSeverity} onChange={e=>setReviewSeverity(e.target.value)}>{Object.entries(severityLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
            <div className="field"><label htmlFor="review-department">Reviewed department recommendation</label><select id="review-department" className="field-select w-full" value={reviewDepartment} onChange={e=>setReviewDepartment(e.target.value)}><option value="">Choose department</option>{departmentOptions.filter(d=>profile?.role !== 'department_admin' || d.id === profile.department_id).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            <div className="field"><label htmlFor="review-feedback">Reviewer feedback (optional)</label><textarea id="review-feedback" className="field-textarea min-h-24" maxLength={600} value={reviewFeedback} onChange={e=>setReviewFeedback(e.target.value)} placeholder="Explain why you accepted, rejected or corrected this suggestion…"/></div>
            <div className="flex flex-wrap gap-2"><Button onClick={()=>submitHumanReview('accepted')} disabled={reviewing}>{reviewing?'Saving…':'Accept reviewed suggestion'}</Button><Button variant="outline" onClick={()=>submitHumanReview('rejected')} disabled={reviewing}>Reject suggestion</Button></div>
          </div> : <div className="border-t mt-5 pt-4"><p className="text-sm font-medium">Human review: {analysis.status}</p>{analysis.reviewed_category && <p className="text-xs text-muted-foreground mt-2">Recorded category: {categoryLabels[analysis.reviewed_category] ?? analysis.reviewed_category} · Severity: {severityLabels[analysis.reviewed_severity ?? ''] ?? '—'}</p>}{analysis.reviewer_feedback && <p className="text-sm mt-2">Feedback: {analysis.reviewer_feedback}</p>}{analysis.reviewed_at && <p className="text-xs text-muted-foreground mt-2">Reviewed by {reviewerName || 'authorized staff'} · {new Date(analysis.reviewed_at).toLocaleString()}</p>}</div>}
          <p className="text-xs text-muted-foreground mt-5">This result is advisory only. The original category, severity, verification status, and assigned department remain unchanged, even after accepting the AI recommendation.</p>
        </> : <><p className="text-xs text-muted-foreground mb-5">No AI analysis selected</p>{[['Suggested category','Not analyzed'],['Suggested severity','Not assessed'],['Model confidence','Unavailable'],['Human review','Required']].map(([label,value])=><div className="analysis-result" key={label}><span>{label}</span><strong className="font-medium">{value}</strong></div>)}</>}
        {analysisHistory.length > 1 && <div className="border-t mt-6 pt-4"><h3 className="font-semibold mb-3">Previous AI analyses</h3><div className="space-y-3">{analysisHistory.slice(1).map((item)=><div key={item.id} className="rounded-md border p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{categoryLabels[item.suggested_category ?? ''] ?? 'Unclassified'} · {severityLabels[item.suggested_severity ?? ''] ?? '—'}</strong><span className="text-xs text-muted-foreground">{item.status}</span></div><p className="text-xs text-muted-foreground mt-1">{new Date(item.created_at).toLocaleString()} · {item.prompt_version === 'citypulse-image-classifier-v1' ? 'Image analysis' : 'Text analysis'} · {item.model}</p>{item.reviewer_feedback && <p className="text-xs mt-2">Reviewer feedback: {item.reviewer_feedback}</p>}</div>)}</div></div>}
      </section>
    </div>}
    <section className="section-layout mt-6">
      <div className="form-section"><div className="flex items-center gap-2 mb-3"><ScanLine className="size-5 text-primary"/><h2 className="mb-0">Image-based infrastructure analysis</h2></div>{selectedIssue?.photo ? <><img src={selectedIssue.photo} alt="Uploaded infrastructure report" className="w-full max-h-64 object-contain rounded-md border bg-muted" loading="lazy" decoding="async"/><p className="text-xs text-muted-foreground mt-2">Using the private photograph already attached to {selectedIssue.id}. The image is retrieved server-side through the signed-in staff member's permissions.</p></> : <div className="info-note"><Info className="size-4 shrink-0 mt-0.5"/>The selected report has no uploaded photograph. Choose a report with a photo in the report selector above.</div>}<div className="info-note mt-4"><Info className="size-4 shrink-0 mt-0.5"/>Only the latest report-stage image is analyzed. JPEG, PNG and WebP up to 8 MB are supported. Image-only estimates may be uncertain and never replace an on-site inspection.</div><Button className="mt-5" onClick={runImageAnalysis} disabled={!selectedIssue?.photo || !selectedIssueId || !consent || imageAnalyzing || !configured}><ScanLine/>{imageAnalyzing ? 'Analyzing photograph…' : 'Analyze report photograph'}</Button></div>
      <div className="panel p-6 flex flex-col justify-between gap-4"><div><div className="flex items-center gap-2 mb-3"><ShieldCheck className="size-5 text-primary"/><h2 className="text-base font-bold">Human decision remains authoritative</h2></div><p className="text-sm text-muted-foreground">AI suggestions are stored separately for audit. Inspectors must verify the real-world issue. No AI output can mark a report Verified, change its official category or severity, or assign it to a department.</p></div><Button variant="outline" className="w-full" asChild><Link to="/report">Create a manual report<ArrowRight/></Link></Button></div>
    </section>
  </>;
}

type ChatMessage = {
  id: string;
  text: string;
  user: boolean;
  source?: 'gemini_live' | 'workspace_synthesis';
  model?: string;
  scope?: string;
  timestamp: string;
};

const suggestionIconMap: Record<AssistantSuggestion['category'], typeof ChartNoAxesCombined> = {
  summary: ChartNoAxesCombined,
  hotspots: MapPin,
  maintenance: Wrench,
  workflow: ShieldCheck,
};

export function AssistantPage() {
  const { issues, role, configured, session } = useCity();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lastMode, setLastMode] = useState<'ready' | 'gemini_live' | 'workspace_synthesis'>('ready');

  const suggestions = useMemo(() => getRoleAssistantSuggestions(role), [role]);
  const scopeBadge =
    role === 'City Administrator'
      ? 'Citywide RLS scope'
      : role === 'Department Administrator'
      ? 'Department RLS scope'
      : role === 'Field Inspector'
      ? 'Inspector RLS scope'
      : role === 'Maintenance Worker'
      ? 'Work-order RLS scope'
      : 'Citizen RLS scope';

  async function send(rawText: string) {
    const question = rawText.trim();
    if (!question || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      text: question,
      user: true,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      if (supabase && configured && session) {
        const { data, error } = await supabase.functions.invoke('citypulse-civic-assistant', {
          body: {
            question,
            history: nextHistory.slice(-4).map((m) => ({
              role: m.user ? 'user' : 'assistant',
              text: m.text,
            })),
          },
        });

        if (!error && data?.reply) {
          setLastMode('gemini_live');
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              text: String(data.reply),
              user: false,
              source: 'gemini_live',
              model: typeof data.model === 'string' ? data.model : 'gemini-3.5-flash-lite',
              scope: typeof data.scope === 'string' ? data.scope : scopeBadge,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
          return;
        }
      }

      // Deterministic, RLS-scoped workspace synthesis fallback when Edge Function is offline/unconfigured
      const localReply = buildLocalCivicAssistantReply(question, issues, role);
      setLastMode('workspace_synthesis');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          text: localReply,
          user: false,
          source: 'workspace_synthesis',
          scope: scopeBadge,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      const localReply = buildLocalCivicAssistantReply(question, issues, role);
      setLastMode('workspace_synthesis');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          text: localReply,
          user: false,
          source: 'workspace_synthesis',
          scope: scopeBadge,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHeading
        title="CityPulse AI civic assistant"
        description="Role-scoped operational intelligence grounded strictly in authorized Sahiwal database records."
      >
        <span className="connection-badge">
          <i />
          {lastMode === 'gemini_live'
            ? `Live Gemini AI · ${scopeBadge}`
            : `RLS-grounded · ${scopeBadge}`}
        </span>
        {messages.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => { setMessages([]); setLastMode('ready'); }}>
            <RotateCcw />
            Clear chat
          </Button>
        )}
      </PageHeading>

      <div className="assistant-layout">
        {!messages.length && (
          <>
            <div className="assistant-welcome">
              <div className="assistant-icon">
                <Sparkles className="size-7" />
              </div>
              <h2>Ask about your reports</h2>
              <p>
                Queries are answered strictly from records visible to your <strong>{role}</strong> account ({issues.length} accessible report{issues.length === 1 ? '' : 's'}). Try a prompt or reference code like <strong>CP-1001</strong>.
              </p>
            </div>
            <div className="suggestion-grid">
              {suggestions.map((s) => {
                const Icon = suggestionIconMap[s.category];
                return (
                  <Button
                    variant="outline"
                    key={s.text}
                    onClick={() => void send(s.text)}
                    disabled={sending}
                  >
                    <Icon className="text-primary" />
                    {s.text}
                  </Button>
                );
              })}
            </div>
          </>
        )}

        <div className="cp-assistant-thread">
          {messages.map((m) => (
            <div key={m.id} className={`chat-message ${m.user ? 'user' : ''}`}>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <strong className="text-primary text-xs uppercase tracking-wider flex items-center gap-1.5">
                  {m.user ? (
                    'You'
                  ) : (
                    <>
                      <Bot className="size-3.5" />
                      {m.source === 'gemini_live'
                        ? `GEMINI AI (${m.model ?? 'FREE-TIER'}) · ${m.scope ?? scopeBadge}`
                        : `WORKSPACE DATA SYNTHESIS · ${m.scope ?? scopeBadge}`}
                    </>
                  )}
                </strong>
                <span className="text-xs text-muted-foreground">{m.timestamp}</span>
              </div>
              <div className="whitespace-pre-line">{m.text}</div>
            </div>
          ))}
          {sending && (
            <div className="chat-message">
              <strong className="block text-primary text-xs mb-1">ANALYZING RLS-SCOPED RECORDS…</strong>
              <span className="text-muted-foreground">Querying authorized civic metrics…</span>
            </div>
          )}
        </div>

        <form
          className="chat-compose"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <Sparkles className="size-4 text-primary shrink-0" />
          <input
            aria-label="Message CityPulse assistant"
            placeholder="Ask about Sahiwal hotspots, SLA deadlines, or a report code (e.g., CP-1001)…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1000}
            disabled={sending}
          />
          <Button size="icon" title="Send message" disabled={!input.trim() || sending} type="submit">
            <Send />
          </Button>
        </form>
        <p className="text-center text-xs text-muted-foreground mt-3">
          Advisory intelligence only · Respects Supabase RLS & role scope · Does not alter official issue statuses or assignments
        </p>
      </div>
    </>
  );
}
