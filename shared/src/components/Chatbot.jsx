import { useState, useRef, useEffect, useCallback } from 'react';
import { useData } from '../context/DataContext';
import { useLocation } from 'react-router-dom';
import { getAppleIntelligenceStatus, runAssistant } from '../utils/aiClient';
import { buildAIWorkspace, buildOverview, WORKSPACE_GUIDE } from '../utils/aiWorkspace';
import { applyPlan, asksForChange, claimsAChange, localToday, planActions } from '../utils/agentActions';
import { Sparkles, X, Send, Bot, User, Trash2, Minimize2 } from '../icons';

function buildConversation(messages, { maxMessages, charBudget }) {
  const recent = messages.filter((m) => !m.isError).slice(-maxMessages);
  const lines = [];
  let used = 0;
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const m = recent[i];
    let content = m.content.length > 1000 ? `${m.content.slice(0, 1000)}…` : m.content;
    // Tell the model earlier requests are settled, so it does not prepare them again.
    if (m.actions?.length) content = `(Prepared changes; the teacher ${m.status === 'done' ? 'applied them' : m.status === 'cancelled' ? 'cancelled them' : 'has not applied them yet'}.)`;
    const line = `${m.role === 'user' ? 'User' : 'Assistant'}: ${content}`;
    if (lines.length > 0 && used + line.length > charBudget) break;
    lines.unshift(line);
    used += line.length;
  }
  return lines.join('\n\n');
}

const SECTION_PATH = /^\/(?:grading|sections|classroom-tools)\/([^/]+)/;

function sectionFromLocation({ pathname, search }) {
  return pathname.match(SECTION_PATH)?.[1] || new URLSearchParams(search).get('section') || null;
}

function buildInstructions(workspace, currentSection, sectionId) {
  const now = new Date();
  return [
    "You are the eSIMS assistant, an AI agent inside a teacher's class record app on this Mac. You read the teacher's data, prepare changes they ask for, and write teaching material such as quizzes, rubrics, lesson plans and messages. Reply briefly, in the language the teacher uses.",
    `Today is ${localToday(now)} (${now.toLocaleDateString('en-US', { weekday: 'long' })}).`,
    currentSection ? `The teacher is looking at ${currentSection}; use it when no class is named.` : '',
    WORKSPACE_GUIDE,
    buildOverview(workspace, sectionId),
  ].filter(Boolean).join('\n\n');
}

function PlanCard({ steps, status, onApply, onCancel }) {
  const runnable = steps.some((step) => step.run);
  const heading = status === 'done' ? 'Result' : status === 'cancelled' ? 'Cancelled — nothing changed' : runnable ? 'Review before saving' : 'Nothing to save yet';
  return (
    <div className="mt-2 rounded-[14px] p-3" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
      <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{heading}</p>
      {steps.map((step, index) => (
        <div key={index} className="mt-2">
          <p className="text-xs font-bold" style={{ color: 'var(--ink)' }}>
            {status === 'done' ? (step.done ? '✓ ' : '✕ ') : ''}{step.title}
          </p>
          {step.details.map((line, i) => <p key={i} className="text-xs leading-5" style={{ color: 'var(--ink)' }}>{line}</p>)}
          {[...step.problems, ...step.notes].map((line, i) => <p key={i} className="text-xs leading-5" style={{ color: 'var(--danger)' }}>{line}</p>)}
        </div>
      ))}
      {status === 'done' && steps.some((step) => step.done) && (
        <p className="mt-2 text-[11px]" style={{ color: 'var(--muted)' }}>Saved. Use Undo at the top to reverse it.</p>
      )}
      {!status && runnable && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={onApply} className="btn-primary !rounded-full !px-4 !py-1.5 text-xs cursor-pointer">Apply</button>
          <button type="button" onClick={onCancel} className="cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>Cancel</button>
        </div>
      )}
    </div>
  );
}

export default function Chatbot() {
  const appData = useData();
  const { data, recycleBin, getGradeSettingsForSection, isSectionArchived } = appData;
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem('sims_chat_history');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState({ available: false, reason: 'Checking on-device model...' });
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const chatRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAppleIntelligenceStatus().then((status) => {
      if (active) setAiStatus(status);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const isAiReady = aiStatus.available;

  const planFor = useCallback((message) => planActions(message.actions, {
    data,
    request: message.request,
    currentSectionId: message.sectionId,
    isSectionArchived,
    getCategories: (sectionId) => getGradeSettingsForSection(sectionId)?.categories || [],
  }), [data, getGradeSettingsForSection, isSectionArchived]);

  const settle = (target, status) => {
    // Re-check against the data as it is now, not as it was when the reply arrived.
    const result = status === 'done' ? applyPlan(planFor(target), appData) : planFor(target);
    const saved = result.map(({ title, details, problems, notes, done }) => ({ title, details, problems, notes, done }));
    setMessages((prev) => prev.map((m) => (m.timestamp === target.timestamp && m.role === 'assistant' ? { ...m, status, result: saved } : m)));
  };

  // Save chat history
  useEffect(() => {
    localStorage.setItem('sims_chat_history', JSON.stringify(messages.slice(-50)));
  }, [messages]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, isMinimized]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const userMessage = { role: 'user', content: text, timestamp: Date.now() };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const history = [...messages, userMessage];
      const workspace = buildAIWorkspace({ data, recycleBin, getGradeSettingsForSection, isSectionArchived });
      const sectionId = sectionFromLocation(location);
      const currentSection = data.sections?.find((section) => section.id === sectionId)?.name;

      const generate = ({ maxMessages, charBudget, insist = false }) => runAssistant({
        instructions: buildInstructions(workspace, currentSection, sectionId),
        prompt: [
          `Conversation:\n${buildConversation(history, { maxMessages, charBudget })}`,
          currentSection ? `Class on screen: ${currentSection}.` : '',
          "Reply to the user's latest message only. Earlier requests are already handled.",
          insist ? 'The latest message asks to change the records. Call the matching tool now, once for each change.' : '',
        ].filter(Boolean).join('\n\n'),
        context: currentSection || '',
        workspace,
        temperature: 0.3,
        maxResponseTokens: 1200,
      });

      let result;
      try {
        result = await generate({ maxMessages: 6, charBudget: 2400 });
      } catch (firstError) {
        if (!/context limit/i.test(String(firstError?.message || firstError))) throw firstError;
        // Long chat overflowed the on-device context: retry with only the latest message.
        result = await generate({ maxMessages: 1, charBudget: 1200 });
      }

      const wantsChange = asksForChange(text, (data.sections || []).map((section) => section.name));
      // The small model sometimes just writes the change out instead of preparing it. Ask once more.
      if (wantsChange && !result.actions.length) {
        result = await generate({ maxMessages: 1, charBudget: 1200, insist: true });
      }

      const prepared = result.actions.length > 0;
      let content = result.text;
      // The app describes changes itself; the model's own wording often says they are already saved.
      if (prepared && (content.length < 400 || claimsAChange(content))) content = 'Here is what I will do. Check it, then press Apply.';
      else if (!prepared && (wantsChange || claimsAChange(content))) content = `${content}\n\n**Nothing was changed in your data.** Say the class, names and numbers, one change at a time.`;
      setMessages(prev => [...prev, {
        role: 'assistant',
        content,
        timestamp: Date.now(),
        ...(prepared ? { actions: result.actions, request: text, sectionId } : {}),
      }]);
    } catch (error) {
      console.error('Chatbot error:', error);
      const errStr = String(error.message || error);
      const errorMsg = `Sorry, something went wrong: ${errStr.length > 150 ? errStr.slice(0, 150) + '…' : errStr}`;
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: errorMsg,
        timestamp: Date.now(),
        isError: true
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [input, isLoading, messages, data, recycleBin, location, getGradeSettingsForSection, isSectionArchived]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => {
    setMessages([]);
    localStorage.removeItem('sims_chat_history');
  };

  // Simple markdown-like rendering
  const renderContent = (text) => {
    // Process text into HTML-safe content with basic markdown
    const lines = text.split('\n');
    const elements = [];
    let listItems = [];

    const flushList = () => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`list-${elements.length}`} className="list-disc list-inside space-y-0.5 my-1">
            {listItems.map((item, i) => <li key={i} className="text-sm">{formatInline(item)}</li>)}
          </ul>
        );
        listItems = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Headers
      if (line.startsWith('### ')) {
        flushList();
        elements.push(<h4 key={i} className="font-semibold text-sm mt-2 mb-1">{formatInline(line.slice(4))}</h4>);
      } else if (line.startsWith('## ')) {
        flushList();
        elements.push(<h3 key={i} className="font-bold text-sm mt-2 mb-1">{formatInline(line.slice(3))}</h3>);
      } else if (line.startsWith('# ')) {
        flushList();
        elements.push(<h2 key={i} className="font-bold text-base mt-2 mb-1">{formatInline(line.slice(2))}</h2>);
      }
      // Bullet list
      else if (line.match(/^[-*]\s/)) {
        listItems.push(line.slice(2));
      }
      // Numbered list
      else if (line.match(/^\d+\.\s/)) {
        listItems.push(line.replace(/^\d+\.\s/, ''));
      }
      // Empty line
      else if (line.trim() === '') {
        flushList();
        if (i > 0 && i < lines.length - 1) {
          elements.push(<div key={i} className="h-2" />);
        }
      }
      // Normal text
      else {
        flushList();
        elements.push(<p key={i} className="text-sm my-0.5">{formatInline(line)}</p>);
      }
    }
    flushList();
    return elements;
  };

  const formatInline = (text) => {
    // Bold
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      // Inline code
      const codeParts = part.split(/(`[^`]+`)/g);
      return codeParts.map((cp, j) => {
        if (cp.startsWith('`') && cp.endsWith('`')) {
          return <code key={`${i}-${j}`} className="px-1 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-xs font-mono">{cp.slice(1, -1)}</code>;
        }
        return cp;
      });
    });
  };

  const example = data.sections?.find((section) => !isSectionArchived(section.id))?.name || 'BSIS 3A';
  const suggestions = [
    `Mark everyone in ${example} present today`,
    `Who has missing scores in ${example}?`,
    `Add a 20-point quiz to ${example}`,
    'Make a 10-item quiz on photosynthesis',
  ];

  return (
    <>
      {/* Floating trigger pill (positioned clear of mobile bottom nav) */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-50 h-12 px-4 rounded-full text-white transition-all flex items-center gap-2 group cursor-pointer active:scale-95"
          style={{ backgroundColor: 'var(--ink)', color: 'var(--surface)', boxShadow: 'var(--shadow-float)' }}
          title="AI Assistant (Apple Intelligence)"
          aria-label="Open AI Assistant"
        >
          <Sparkles className="w-5 h-5" style={{ color: 'var(--brand)' }} />
          <span className="text-xs font-semibold tracking-tight hidden sm:inline">Assistant</span>
          {messages.length === 0 && (
            <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: 'var(--brand)' }} />
          )}
        </button>
      )}

      {/* Chat window */}
      {isOpen && (
        <div
          ref={chatRef}
          className={`fixed z-50 flex flex-col overflow-hidden transition-all duration-200 animate-scale-in ${isMinimized
              ? 'bottom-24 right-4 lg:bottom-6 lg:right-6 w-72 h-13 rounded-full'
              : 'bottom-24 right-4 lg:bottom-6 lg:right-6 w-[380px] h-[540px] max-h-[75vh] rounded-[24px] sm:w-[400px]'
            }`}
          style={{
            maxWidth: 'calc(100vw - 2rem)',
            backgroundColor: 'var(--surface)',
            boxShadow: 'var(--shadow-float)',
            border: '1px solid var(--line)',
          }}
        >
          {/* Header */}
          <div
            className="flex items-center gap-3 px-4 py-3 text-white cursor-pointer shrink-0"
            style={{ background: 'linear-gradient(135deg, #0AA64F 0%, #077D3C 100%)' }}
            onClick={() => isMinimized && setIsMinimized(false)}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15">
              <Sparkles className="w-4 h-4 text-white" />
            </span>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-sm leading-tight">AI Assistant</h3>
              {!isMinimized && (
                <p className="text-[11px] text-emerald-100/90 truncate">
                  Reads your classes and does tasks
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              {!isMinimized && messages.length > 0 && (
                <button
                  onClick={(e) => { e.stopPropagation(); clearChat(); }}
                  className="p-1.5 hover:bg-white/15 rounded-full transition-colors cursor-pointer"
                  title="Clear chat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); setIsMinimized(!isMinimized); }}
                className="p-1.5 hover:bg-white/15 rounded-full transition-colors cursor-pointer"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setIsOpen(false); setIsMinimized(false); }}
                className="p-1.5 hover:bg-white/15 rounded-full transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Messages area */}
          {!isMinimized && (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && !isAiReady && (
                  <div className="text-center py-8 px-2">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[16px]" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>
                      <Bot className="w-6 h-6" />
                    </div>
                    <p className="font-bold text-sm" style={{ color: 'var(--ink)' }}>On-Device AI Not Available</p>
                    <p className="text-xs mt-1 leading-5" style={{ color: 'var(--muted)' }}>
                      {aiStatus.reason || 'Turn on Apple Intelligence in System Settings.'}
                    </p>
                  </div>
                )}

                {messages.length === 0 && isAiReady && (
                  <div className="text-center py-6">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-[18px]" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}>
                      <Sparkles className="w-7 h-7" />
                    </div>
                    <p className="font-bold text-sm" style={{ color: 'var(--ink)' }}>Hi! What should I do?</p>
                    <p className="text-xs mt-1 mb-3" style={{ color: 'var(--muted)' }}>
                      Ask about your classes, have me record things, or have me write something. Nothing is saved until you press Apply.
                    </p>
                    <div className="space-y-2">
                      {suggestions.map((q, i) => (
                        <button
                          key={i}
                          onClick={() => { setInput(q); setTimeout(() => inputRef.current?.focus(), 50); }}
                          className="block w-full text-left text-xs px-3.5 py-2.5 rounded-[14px] transition-colors cursor-pointer"
                          style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg, idx) => (
                  <div key={idx} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'assistant' && (
                      <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-[18px] px-3.5 py-2.5 ${msg.role === 'user' ? 'rounded-br-sm text-white' : 'rounded-bl-sm'}`}
                      style={msg.role === 'user'
                        ? { backgroundColor: 'var(--brand)' }
                        : msg.isError
                          ? { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }
                          : { backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <div className="prose-sm">
                          {renderContent(msg.content)}
                          {msg.actions?.length > 0 && (
                            <PlanCard
                              steps={msg.result || planFor(msg)}
                              status={msg.status}
                              onApply={() => settle(msg, 'done')}
                              onCancel={() => settle(msg, 'cancelled')}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                ))}

                {isLoading && (
                  <div className="flex gap-2.5">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className="rounded-[18px] rounded-bl-sm px-4 py-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: 'var(--brand)', animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: 'var(--brand)', animationDelay: '140ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: 'var(--brand)', animationDelay: '280ms' }} />
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input area */}
              <div className="shrink-0 p-3" style={{ borderTop: '1px solid var(--line)' }}>
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask, or tell me what to do..."
                    className="input-field !rounded-[18px] flex-1 resize-none px-3.5 py-2 text-sm max-h-24"
                    rows={1}
                    disabled={isLoading || !isAiReady}
                    onInput={e => {
                      e.target.style.height = 'auto';
                      e.target.style.height = Math.min(e.target.scrollHeight, 96) + 'px';
                    }}
                  />
                  <button
                    onClick={sendMessage}
                    disabled={!input.trim() || isLoading || !isAiReady}
                    className="btn-primary !rounded-full h-10 w-10 !p-0 flex items-center justify-center shrink-0 disabled:opacity-40"
                    title="Send message"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[10px] mt-1.5 text-center" style={{ color: 'var(--muted)' }}>
                  Runs on this Mac with Apple Intelligence. Check names and numbers before Apply.
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
