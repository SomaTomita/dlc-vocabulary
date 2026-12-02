import { useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent, ReactNode } from 'react';
import numbers from '../content/numbers.json';
import coverage from '../content/coverage.json';
import { playDutch, stopAudio } from './audio';
import { completedExercise, exerciseChoices, normalizeAnswer, verbExercise, verbReview } from './verb-review';
import type { Exercise } from './verb-review';
import {
  allTopics, answer, availableWords, changeMode, changeTopics, createSession, expected, getWord, isCorrectAnswer, localDay, mergeStudy, next,
  normalize, normalizeDutchAnswer, prompt, questionMode, relatedGroups, restore, restoreTab, roundMistakes, selectedTopics, storageKey, tabKey, topicCounts, topics, words,
} from './study';
import type { Mode, Rating, Word } from './study';

const modes: Record<Mode, string> = {
  choice: 'Four choices', listen: 'Listening', typing: 'Type in Dutch', flashcards: 'Flashcards', mixed: 'Mixed practice',
};

function ModePicker({ value, onChange, deferred = false }: {
  value: Mode;
  onChange: (mode: Mode) => void;
  deferred?: boolean;
}) {
  return <label className="mode-picker">Mode
    <select value={value} aria-describedby={deferred ? 'mode-help' : undefined}
      onChange={event => onChange(event.target.value as Mode)}>
      {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  </label>;
}

function Icon({ name }: { name: 'audio' | 'arrow' | 'check' | 'chevron' | 'cross' | 'reveal' }) {
  const path = {
    audio: 'M3 9v6h4l5 4V5L7 9H3zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10',
    arrow: 'M4 12h15m-6-6 6 6-6 6',
    check: 'm5 12 4 4L19 6',
    chevron: 'm6 9 6 6 6-6',
    cross: 'm6 6 12 12M18 6 6 18',
    reveal: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z M14 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0z',
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path[name]} /></svg>;
}

function AudioButton({ text, onPlay, compact = false }: { text: string; onPlay: (text: string) => void; compact?: boolean }) {
  return <button className={compact ? 'icon compact' : 'icon'} onClick={() => onPlay(text)} aria-label="Play pronunciation" title="Play pronunciation"><Icon name="audio" /></button>;
}

function VerbFormQuestion({ exercise }: { exercise: Exercise }) {
  const [choices] = useState(() => exerciseChoices(exercise));
  const [input, setInput] = useState('');
  const [answer, setAnswer] = useState<string>();
  const correct = exercise.answers.some(value => normalizeAnswer(value) === normalizeAnswer(answer ?? ''));
  return <div className="verb-form-question">
    <p className="small">{exercise.title}</p>
    <p lang="nl-BE">{exercise.prompt.replaceAll('…', '___')}</p>
    {exercise.cue && <p className="small">{exercise.cue}</p>}
    {answer !== undefined ? <p role="status" className="small">
      {correct ? 'Correct' : 'Answer'} · <span lang="nl-BE">{completedExercise(exercise)}</span>
    </p> : choices.length ? <div className="verb-form-choices">
      {choices.map(option => <button key={option} type="button" lang="nl-BE" onClick={() => setAnswer(option)}>{option}</button>)}
    </div> : <form className="answer-form" onSubmit={event => {
      event.preventDefault();
      if (input.trim()) setAnswer(input);
    }}>
      <input aria-label="Present tense answer" value={input} onChange={event => setInput(event.target.value)} autoComplete="off" />
      <button className="primary" disabled={!input.trim()}>Check form</button>
    </form>}
  </div>;
}

function Feedback({ word, onPlay, expanded = false, verbQuestion }: {
  word: Word;
  onPlay: (text: string) => void;
  expanded?: boolean;
  verbQuestion?: { index: number; withChoices: boolean };
}) {
  const present = verbReview(word.id);
  const forms = word.forms.filter(form => form.label !== 'Present' || !present.length);
  const exercise = verbQuestion && verbExercise(word.id, word.nl, verbQuestion.index, verbQuestion.withChoices);
  const table = present.length > 0 && <dl className="forms">{present.map(([subject, values]) => <div key={subject}>
    <dt>{subject}</dt><dd lang="nl-BE">{values.join(' / ')}</dd>
  </div>)}</dl>;
  return <div className="feedback-detail">
    {!!forms.length && <dl className="forms">
      {word.kind === 'noun' && forms.some(form => form.label === 'Plural') && <div><dt>Singular</dt><dd><span lang="nl-BE">{word.nl}</span><AudioButton text={word.nl} onPlay={onPlay} compact /></dd></div>}
      {forms.map(form => <div key={form.label}><dt>{form.label}</dt><dd><span lang="nl-BE">{form.text}</span><AudioButton text={form.text} onPlay={onPlay} compact /></dd></div>)}
    </dl>}
    {table && <details>
      <summary>Present forms</summary>
      {exercise ? <>
        <VerbFormQuestion key={verbQuestion.index} exercise={exercise} />
        <details><summary>Show all forms</summary>{table}</details>
      </> : table}
    </details>}
    {relatedGroups(word).map(([key, group]) => <details key={key} open={expanded || undefined}>
      <summary>{group.title}</summary>
      <table><tbody>{group.rows.map(([use, dutch, english]) => <tr key={dutch}>
        {use && <td>{use}</td>}<th scope="row" lang="nl-BE">{dutch}</th><td>{english}</td>
        <td><AudioButton text={dutch} onPlay={onPlay} compact /></td>
      </tr>)}</tbody></table>
    </details>)}
    {word.forms.some(form => form.label === 'Ordinal') && <details>
      <summary>Number patterns</summary>
      <p className="small">1–19 usually take <b>-de</b>. Remember <span lang="nl-BE">eerste, derde, achtste</span>. From 20 onward, look for <b>-ste</b>.</p>
      <table><thead><tr><th>Number</th><th>Cardinal</th><th>Ordinal</th></tr></thead>
        <tbody>{numbers.map(([number, cardinal, ordinal]) => <tr key={number}><th scope="row">{number}</th>
          <td lang="nl-BE">{cardinal} <AudioButton text={String(cardinal)} onPlay={onPlay} compact /></td><td lang="nl-BE">{ordinal} <AudioButton text={String(ordinal)} onPlay={onPlay} compact /></td></tr>)}</tbody></table>
    </details>}
  </div>;
}

function Activity({ history, onClear }: { history: Record<string, string[]>; onClear: () => void }) {
  const [date, select] = useState(localDay());
  const dates = Array.from({ length: 84 }, (_, i) => localDay(i - 83));
  const selectedCount = history[date]?.length ?? 0;
  const studyDays = Object.values(history).filter(day => day.length > 0).length;
  return <section className="surface">
    <h1>Activity</h1>
    <p className="small">{studyDays} {studyDays === 1 ? 'study day' : 'study days'}</p>
    <div className="calendar" aria-label="Daily practice over the last 12 weeks">
      {dates.map(day => {
        const count = history[day]?.length ?? 0;
        const level = count >= 30 ? 3 : count >= 10 ? 2 : count > 0 ? 1 : 0;
        return <button key={day} className={`day level-${level}`} aria-label={`${day}, ${count} words answered`}
          aria-pressed={date === day} title={`${day} · ${count} words answered`} onClick={() => select(day)} />;
      })}
    </div>
    <p aria-live="polite">{date} · {selectedCount} {selectedCount === 1 ? 'word' : 'words'} answered</p>
    <button className="text-button" onClick={onClear} disabled={!studyDays}>Clear activity</button>
  </section>;
}

function Browse({ onPlay }: { onPlay: (text: string) => void }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(60);
  const results = words.filter(word => normalize([word.nl, word.en, ...word.forms.map(form => form.text)].join(' ')).includes(normalize(query)));
  return <section className="surface">
    <h1>Words</h1>
    <input className="search" aria-label="Search Dutch or English" placeholder="Search Dutch or English" value={query} onChange={event => { setQuery(event.target.value); setLimit(60); }} />
    <p className="small">{results.length} entries</p>
    <div className="word-list">{results.slice(0,limit).map(word => <article key={word.id}>
      <div className="word-row"><div><b lang="nl-BE">{word.nl}</b><p>{word.en}</p></div><AudioButton text={word.nl} onPlay={onPlay} /></div>
      <details><summary>Word details</summary><Feedback word={word} onPlay={onPlay} />
        <p className="small">{word.source.file}, {word.source.location}</p>
        {'dictionary' in word && typeof word.dictionary === 'string' &&
          <p className="small"><a href={'https://en.wiktionary.org/wiki/' + encodeURIComponent(word.dictionary) + '#Dutch'}>Dictionary source</a></p>}
      </details>
    </article>)}</div>
    {results.length > limit && <button className="text-button" onClick={() => setLimit(current => current + 60)}>Load more</button>}
  </section>;
}

function TopicPicker({ selection, onChange, showLegend = true }: {
  selection: string[];
  onChange: (selection: string[]) => void;
  showLegend?: boolean;
}) {
  return <fieldset className="topic-picker">
    <legend className={showLegend ? undefined : 'sr-only'}>Topics</legend>
    <div className="topic-options">
      {topics.map(topic => <label key={topic} className={topic === allTopics ? 'topic-option topic-option-all' : 'topic-option'}>
        <input type="checkbox" checked={topic === allTopics ? selection.length === 0 : selection.includes(topic)}
          onChange={event => {
            if (topic === allTopics) { onChange([]); return; }
            if (!event.target.checked) { onChange(selection.filter(item => item !== topic)); return; }
            onChange([...selection, topic]);
          }} />
        <span className="topic-label">{topic}</span> <span className="topic-count">{topicCounts[topic]}</span>
      </label>)}
    </div>
  </fieldset>;
}

function RoundReview({ missedWords }: { missedWords: string[] }) {
  const topics = roundMistakes(missedWords);
  if (!topics.length) return <p className="small">No incorrect answers this round.</p>;

  return <section className="round-review" aria-labelledby="round-review-title">
    <h2 id="round-review-title">Most missed topics</h2>
    <dl>{topics.map(([topic, count]) => <div key={topic}>
      <dt>{topic}</dt>
      <dd>{count} {count === 1 ? 'word' : 'words'}</dd>
    </div>)}</dl>
  </section>;
}

function readView() {
  const view = location.hash.slice(1);
  return ['words', 'activity', 'settings'].includes(view) ? view : 'practice';
}

export default function App() {
  const [[initial, storageOk]] = useState(restore);
  const [tab] = useState(() => {
    const saved = restoreTab();
    if (saved && (saved.studyReset ?? 0) === (initial.studyReset ?? 0)) return saved;
    const legacy = initial.session;
    if (legacy?.date === localDay() && legacy.queue.length && !legacy.first
        && !initial.studyReset && (legacy.result || initial.history[legacy.date]?.length)) {
      return { session: { ...legacy, first: legacy.queue[0] }, input: '', flipped: false };
    }
  });
  const [study, setStudy] = useState(() => ({
    ...initial, session: tab?.session ?? initial.session ?? createSession(initial),
  }));
  const [view, setView] = useState(readView);
  const [input, setInput] = useState(tab?.input ?? '');
  const [flipped, flip] = useState(tab?.flipped ?? false);
  const [started, setStarted] = useState(!!tab);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [audioBusy, setAudioBusy] = useState(false);
  const [storageError, setStorageError] = useState(!storageOk);
  const playing = useRef(false);
  const session = study.session;
  const activeMode = questionMode(session);
  const selectedMode = session.pendingMode ?? session.mode;
  const word = getWord(session.queue[0]);
  const seen = new Set(session.completed ?? []);
  if (word) seen.add(word.id);
  const practiced = study.history[localDay()]?.length ?? 0;
  const remaining = words.filter(entry => !study.review[entry.id]).length;
  const selection = selectedTopics(session);
  const nextSize = Math.min(study.goal, availableWords(selection).length);
  const shortRoundHint = nextSize < study.goal && <p className="small" role="status">
    Your selected topics have {nextSize} {nextSize === 1 ? 'word' : 'words'}. Check more topics below for a {study.goal}-word round.
  </p>;

  useEffect(() => {
    try {
      const [saved, valid] = restore();
      if (!valid) {
        setStorageError(true);
        return;
      }
      if ((saved.activityReset ?? 0) > (study.activityReset ?? 0)
          || (saved.studyReset ?? 0) > (study.studyReset ?? 0)) return;
      localStorage.setItem(storageKey, JSON.stringify(mergeStudy(study, saved)));
    } catch { setStorageError(true); }
  }, [study]);

  useEffect(() => {
    try {
      if (started) {
        sessionStorage.setItem(tabKey, JSON.stringify({ session, input, flipped, studyReset: study.studyReset }));
      } else {
        sessionStorage.removeItem(tabKey);
      }
    } catch { setStorageError(true); }
  }, [started, session, input, flipped, study.studyReset]);

  useEffect(() => {
    function syncResets(event: StorageEvent) {
      if (event.key !== storageKey) return;
      const [saved, valid] = restore();
      if (!valid) return;
      const clearedActivity = (saved.activityReset ?? 0) > (study.activityReset ?? 0);
      const clearedStudy = (saved.studyReset ?? 0) > (study.studyReset ?? 0);
      if (!clearedActivity && !clearedStudy) return;
      if (clearedStudy) {
        stopAudio();
        setStarted(false);
        setInput('');
        flip(false);
        setAudioError('');
      }
      setStudy(current => {
        const history = clearedActivity ? saved.history : current.history;
        const base = { ...current, history, activityReset: clearedActivity ? saved.activityReset : current.activityReset };
        if (!clearedStudy) return base;
        const reset = { ...base, review: saved.review, studyReset: saved.studyReset, session: undefined };
        return { ...reset, session: createSession(reset, selectedTopics(current.session), current.session.pendingMode ?? current.session.mode) };
      });
    }
    window.addEventListener('storage', syncResets);
    return () => window.removeEventListener('storage', syncResets);
  }, [study.activityReset, study.studyReset]);

  useEffect(() => {
    const change = () => {
      stopAudio();
      setAudioError('');
      setView(readView());
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  function play(text: string) {
    if (playing.current) return;
    playing.current = true;
    setAudioBusy(true);
    setAudioError('');
    void playDutch(text).catch(() => {
      setAudioError('Audio could not play. Tap the speaker to try again.');
    }).finally(() => {
      playing.current = false;
      setAudioBusy(false);
    });
  }

  function preventRepeatedAction(event: MouseEvent) {
    if (!playing.current && event.detail <= 1) return;
    if (!(event.target instanceof Element) || !event.target.closest('button, input, label, select, summary, a')) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function advance() {
    if (playing.current) return;
    setInput('');
    flip(false);
    setAudioError('');
    setStudy(current => current.session.result
      ? { ...current, session: next(current.session) }
      : current);
  }

  function newSession() {
    stopAudio();
    setAudioError('');
    setInput('');
    flip(false);
    setStudy(current => ({
      ...current,
      session: createSession(current, selectedTopics(current.session), current.session.pendingMode ?? current.session.mode),
    }));
  }

  function updateTopics(nextTopics: string[]) {
    setStudy(current => ({
      ...current,
      session: started
        ? changeTopics(current, current.session, nextTopics)
        : createSession(current, nextTopics, current.session.pendingMode ?? current.session.mode),
    }));
  }

  function updateMode(mode: Mode) {
    setStudy(current => ({ ...current, session: changeMode(current.session, mode, started && current.session.queue.length > 0) }));
  }

  function clearActivity() {
    if (!window.confirm('Clear the activity calendar and daily counts? Word progress will be kept.')) return;
    setStudy(current => ({
      ...current, history: {}, activityReset: Math.max(Date.now(), (current.activityReset ?? 0) + 1),
    }));
  }

  function clearStudyHistory() {
    if (!window.confirm('Clear word progress, reviews and the current round? Activity will be kept.')) return;
    stopAudio();
    setStarted(false);
    setInput('');
    flip(false);
    setAudioError('');
    setStudy(current => {
      const reset = { ...current, review: {}, studyReset: Math.max(Date.now(), (current.studyReset ?? 0) + 1), session: undefined };
      return { ...reset, session: createSession(reset, selectedTopics(current.session), current.session.pendingMode ?? current.session.mode) };
    });
  }

  function submit(value: string) {
    if (!word || playing.current) return;
    const correct = isCorrectAnswer(word, activeMode, value);
    setStudy(current => ({ ...current, ...answer(current, current.session, correct ? 'correct' : 'wrong', value) }));
  }

  function rate(grade: Rating) {
    if (playing.current) return;
    setStudy(current => ({ ...current, ...answer(current, current.session, grade) }));
  }

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!started || view !== 'practice' || session.result || playing.current || event.repeat || event.altKey || event.ctrlKey || event.metaKey
          || (event.target instanceof HTMLElement && ['INPUT', 'SELECT', 'BUTTON', 'SUMMARY', 'A'].includes(event.target.tagName))) return;
      const option = session.options[Number(event.key) - 1];
      if (option && /^[1-4]$/.test(event.key)) { event.preventDefault(); submit(option); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const pendingCoverage = (coverage.audit['check-gloss'] ?? 0) + (coverage.audit['check-source'] ?? 0);
  const navigation = [['practice','Practice'], ['words','Words'], ['activity','Activity'], ['settings','Settings']];
  let content: ReactNode;
  if (view === 'words') content = <Browse onPlay={play} />;
  else if (view === 'activity') content = <Activity history={study.history} onClear={clearActivity} />;
  else if (view === 'settings') content = <section className="surface settings">
    <h1>Settings</h1>
    <ModePicker value={selectedMode} onChange={updateMode} deferred={started && !!word} />
    {started && word && <p id="mode-help" className="small">Applies from the next question.</p>}
    <label>Daily goal<select value={study.goal} onChange={event => {
      const goal = Number(event.target.value);
      setStudy(current => ({ ...current, goal }));
    }}>{[10,20,30,40,50].map(goal => <option key={goal}>{goal}</option>)}</select></label>
    <TopicPicker selection={selection} onChange={updateTopics} />
    <button className="text-button" onClick={clearStudyHistory}>Clear study history</button>
    <details><summary>Course coverage</summary><p>{words.length} study entries. The source index records {coverage.sourceWordCandidates.toLocaleString('en')} Dutch candidates and expressions across {coverage.pdfPages.toLocaleString('en')} PDF pages. We update the deck as new course materials are added.</p>
      {pendingCoverage > 0 && <p>{pendingCoverage.toLocaleString('en')} observations await a source or meaning check.</p>}
      {(coverage.audit['unconfirmed-ocr'] ?? 0) > 0 && <p>{coverage.audit['unconfirmed-ocr']} OCR-only readings lacked source confirmation and were left out of the deck.</p>}
      <p className="small"><a href="https://kaikki.org/dictionary/Dutch/">Dictionary data from English Wiktionary via Kaikki</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></p>
    </details>
  </section>;
  else if (!started) content = <section className="surface start-screen">
    <ModePicker value={selectedMode} onChange={updateMode} />
    <button className="primary" disabled={!nextSize} onClick={() => {
      newSession();
      setStarted(true);
    }}>Start <Icon name="arrow" /></button>
    {shortRoundHint}
  </section>;
  else if (!word) content = <section className="surface round-complete">
    <h1>Round complete</h1>
    {session.completed && <p>{seen.size} {seen.size === 1 ? 'word' : 'words'} seen this round</p>}
    {session.missedWords && <RoundReview missedWords={session.missedWords} />}
    {shortRoundHint}
    <ModePicker value={selectedMode} onChange={updateMode} />
    {nextSize > 0 && <button className="primary" onClick={() => newSession()}>Start next {nextSize} <Icon name="arrow" /></button>}
  </section>;
  else {
    const dutchPrompt = activeMode !== 'listen' && activeMode !== 'typing' && !(word.kind === 'ordinal' && activeMode === 'choice');
    const typedAlternative = activeMode === 'typing' && session.result === 'correct' && session.selected
      && normalizeDutchAnswer(session.selected) !== normalizeDutchAnswer(word.nl);
    content = <section className="surface practice" aria-label="Vocabulary question">
      <div className="question-top"><span>{session.isRetry ? 'Review · ' : session.question ? 'Question ' + session.question + ' · ' : ''}{word.topic}{word.kind === 'ordinal' && activeMode === 'choice' ? ' · Ordinal' : ''}{session.mode === 'mixed' && ` · ${modes[activeMode]}`}</span>
        <AudioButton text={word.nl} onPlay={play} />
      </div>
      <h1 key={word.id} lang={dutchPrompt ? 'nl-BE' : 'en'}>{prompt(word, activeMode)}</h1>
      {session.options.length > 0 && <ol className="choices">
        {session.options.map((option,index) => {
          const right = !!session.result && option === expected(word, activeMode);
          const wrong = session.result === 'wrong' && option === session.selected;
          return <li key={option}><button disabled={!!session.result} onClick={() => submit(option)}
            className={right ? 'right' : wrong ? 'wrong' : ''}>
            <span className="key">{index + 1}</span><span>{option}</span>
            {right && <Icon name="check" />}{wrong && <Icon name="cross" />}
          </button></li>;
        })}
      </ol>}
      {activeMode === 'typing' && !session.result && <form className="answer-form" onSubmit={(event: FormEvent) => { event.preventDefault(); submit(input); }}>
        <input aria-label="Your Dutch answer" autoComplete="off" value={input} onChange={event => setInput(event.target.value)} placeholder="Type the Dutch answer" />
        <button className="primary" disabled={!input.trim()}>Check</button>
      </form>}
      {!session.result && activeMode === 'flashcards' && flipped && <div className="flashcard-answer">
        <p>{word.en}</p>
        <div className="answer-form"><button className="primary" onClick={() => rate('wrong')}>Review again</button>
          <button className="primary" onClick={() => rate('correct')}>I knew it</button></div>
      </div>}
      {!session.result && !flipped && <button className="text-button" onClick={() => {
        if (activeMode === 'flashcards') flip(true);
        else rate('reveal');
      }}>Show answer</button>}
      {session.result && <div className="result">
        <div role="status" className={`answer-feedback ${session.result}`}>
          <strong>
            <Icon name={session.result === 'correct' ? 'check' : session.result === 'wrong' ? 'cross' : 'reveal'} />
            {session.result === 'correct' ? 'Correct' : session.result === 'wrong' ? 'Incorrect' : 'Answer revealed'}
          </strong>
          <span>{session.result === 'wrong' && <>Correct answer · </>}
            {typedAlternative && <><span lang="nl-BE">{session.selected}</span> · Also accepted · </>}
            <span lang="nl-BE">{word.nl}</span> · {word.en}</span>
        </div>
        <Feedback key={word.id + ':' + session.question} word={word} onPlay={play} expanded={session.result === 'correct'}
          verbQuestion={{ index: Math.max(0, (session.question ?? 1) - 1), withChoices: activeMode !== 'typing' && activeMode !== 'flashcards' }} />
        <button className="primary next" onClick={advance}>Next <Icon name="arrow" /></button>
      </div>}
    </section>;
  }

  return <fieldset className="app app-controls" disabled={audioBusy} onClickCapture={preventRepeatedAction}>
    <legend className="sr-only">Dutch Vocabulary</legend>
    <header><a className="brand" href="#practice">
      <img src={import.meta.env.BASE_URL + 'flag-icon.png'} alt="" width="32" height="32" />
      Dutch Vocabulary
    </a>
      <nav aria-label="Main navigation">{navigation.map(([key,label]) => <a key={key} href={'#' + key}
        aria-current={view === key ? 'page' : undefined}>{label}</a>)}</nav>
    </header>
    <main>
      {view === 'practice' && <div className="session-bar">
        {started && word && <button className="text-button topic-toggle" aria-expanded={topicsOpen} aria-controls="round-topics"
          onClick={() => setTopicsOpen(open => !open)}>Topics <Icon name="chevron" /></button>}
        <a href="#activity" className="daily"><progress value={Math.min(practiced, study.goal)} max={study.goal} aria-label="Daily goal" />
          <span>Today · {practiced} / {study.goal} answered</span></a>
      </div>}
      {view === 'practice' && <p className="small round-progress">
        {started && session.size ? `Round · ${seen.size} / ${session.size} seen · ` : ''}
        {remaining} of {words.length} words left
      </p>}
      {view === 'practice' && started && word && <div id="round-topics" hidden={!topicsOpen}>
        <TopicPicker selection={selection} onChange={updateTopics} showLegend={false} />
      </div>}
      {content}
      {view === 'practice' && (!started || !word) &&
        <TopicPicker selection={selection} onChange={updateTopics} />}
      {audioError && <p role="status" className="small">{audioError}</p>}
      {storageError && <p role="status" className="small">Saved progress could not be restored or saved in this browser.</p>}
    </main>
  </fieldset>;
}
