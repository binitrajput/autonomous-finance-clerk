import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Loader2, Mic, Plus, Square } from 'lucide-react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface CommandBarProps {
  isRunning: boolean;
  uploading: boolean;
  onSubmitQuery: (query: string) => void;
  onAttachFile: (file: File) => void;
}

export function CommandBar({
  isRunning,
  uploading,
  onSubmitQuery,
  onAttachFile,
}: CommandBarProps) {
  const [query, setQuery] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isRecordingRef = useRef(false);
  const baseQueryRef = useRef('');
  const confirmedPreviewRef = useRef('');
  const livePreviewRef = useRef('');
  const displayedQueryRef = useRef('');
  const targetQueryRef = useRef('');
  const animTimerRef = useRef<number | null>(null);

  const stopCharAnimation = () => {
    if (animTimerRef.current !== null) {
      window.clearInterval(animTimerRef.current);
      animTimerRef.current = null;
    }
  };

  const animateQueryTo = (nextTarget: string) => {
    targetQueryRef.current = nextTarget;
    if (displayedQueryRef.current === nextTarget) {
      stopCharAnimation();
      return;
    }
    if (animTimerRef.current !== null) return;

    animTimerRef.current = window.setInterval(() => {
      const curr = displayedQueryRef.current;
      const target = targetQueryRef.current;
      if (curr === target) {
        stopCharAnimation();
        return;
      }

      let prefixLen = 0;
      const minLen = Math.min(curr.length, target.length);
      while (prefixLen < minLen && curr[prefixLen] === target[prefixLen]) {
        prefixLen += 1;
      }

      let next: string;
      if (curr.length > prefixLen) {
        const excess = curr.length - prefixLen;
        const eraseStep = excess > 16 ? 3 : excess > 6 ? 2 : 1;
        next = curr.slice(0, Math.max(prefixLen, curr.length - eraseStep));
      } else {
        const remaining = target.length - curr.length;
        const addStep = remaining > 28 ? 3 : remaining > 12 ? 2 : 1;
        next = target.slice(0, curr.length + addStep);
      }

      displayedQueryRef.current = next;
      setQuery(next);
      if (textInputRef.current) {
        textInputRef.current.scrollLeft = textInputRef.current.scrollWidth;
      }
    }, 18);
  };

  const stopLivePreview = () => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore if already stopped
      }
    }
  };

  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      stopCharAnimation();
      stopLivePreview();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startLivePreview = () => {
    const win = window as Window & {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const launch = () => {
      if (!isRecordingRef.current) return;
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-IN';

      let sessionFinal = '';
      rec.onresult = (event) => {
        if (!isRecordingRef.current) return;
        let finalChunk = '';
        let interimChunk = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalChunk += `${text} `;
          } else {
            interimChunk += text;
          }
        }
        sessionFinal = finalChunk.trim();
        const combinedLive = [confirmedPreviewRef.current, sessionFinal, interimChunk.trim()]
          .filter(Boolean)
          .join(' ')
          .trim();
        livePreviewRef.current = combinedLive;
        const base = baseQueryRef.current;
        animateQueryTo(base ? (combinedLive ? `${base} ${combinedLive}` : base) : combinedLive);
      };

      rec.onerror = (event) => {
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          stopLivePreview();
        }
      };

      rec.onend = () => {
        if (sessionFinal) {
          confirmedPreviewRef.current = [confirmedPreviewRef.current, sessionFinal]
            .filter(Boolean)
            .join(' ')
            .trim();
        }
        if (isRecordingRef.current) {
          // Keep live preview running across browser auto-pauses until user clicks Stop
          setTimeout(launch, 150);
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        // MediaRecorder still captures audio even if browser preview fails to start
      }
    };

    launch();
  };

  const stopRecordingAndTranscribe = () => {
    isRecordingRef.current = false;
    stopLivePreview();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const toggleMic = async () => {
    setMicError(null);
    if (isRecording) {
      stopRecordingAndTranscribe();
      return;
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone requires HTTPS or http://localhost:8000 (not 0.0.0.0).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      baseQueryRef.current = query.trim();
      confirmedPreviewRef.current = '';
      livePreviewRef.current = '';
      displayedQueryRef.current = query;
      targetQueryRef.current = query;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        if (blob.size === 0) return;

        setIsTranscribing(true);
        try {
          const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
          const form = new FormData();
          form.append('file', blob, `voice_command.${ext}`);
          const res = await fetch('/api/audio/transcribe', {
            method: 'POST',
            body: form,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setMicError(data.detail || 'Transcription failed.');
            return;
          }
          if (data.text) {
            const base = baseQueryRef.current;
            animateQueryTo(base ? `${base} ${data.text}` : data.text);
          } else if (!livePreviewRef.current) {
            setMicError('No speech detected in recording.');
          }
        } catch {
          if (!livePreviewRef.current) {
            setMicError('Could not reach transcription server.');
          }
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      isRecordingRef.current = true;
      recorder.start();
      setIsRecording(true);
      startLivePreview();
    } catch {
      isRecordingRef.current = false;
      setMicError('Microphone permission denied. Allow mic access in your browser.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRecording) {
      stopRecordingAndTranscribe();
      return;
    }
    const trimmed = query.trim();
    if (!trimmed || isRunning || isTranscribing) return;
    onSubmitQuery(trimmed);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onAttachFile(f);
          e.target.value = '';
        }}
      />
      <div
        className={`flex items-center gap-2 rounded-full border bg-white px-2.5 py-1.5 shadow-xs transition ${
          isRecording
            ? 'border-[#111827]'
            : 'border-[#E2E8F0] focus-within:border-[#111827]'
        }`}
      >
        <button
          type="button"
          disabled={isRunning || uploading || isRecording}
          onClick={() => fileInputRef.current?.click()}
          title="Attach invoice PDF or photo"
          aria-label="Attach invoice PDF or photo"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172033] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
        </button>

        <input
          ref={textInputRef}
          type="text"
          value={query}
          disabled={isRunning || isTranscribing}
          onChange={(e) => {
            stopCharAnimation();
            displayedQueryRef.current = e.target.value;
            targetQueryRef.current = e.target.value;
            setQuery(e.target.value);
          }}
          placeholder={
            isRecording
              ? 'Recording... click stop when finished speaking'
              : isTranscribing
              ? 'Transcribing with Whisper...'
              : "Ask Finance Clerk — e.g. 'Process the latest Tata invoice'..."
          }
          aria-label="Ask Finance Clerk in plain English"
          className="min-w-0 flex-1 bg-transparent px-1 text-sm text-[#172033] placeholder:text-[#94A3B8] focus:outline-none disabled:opacity-60"
        />

        <button
          type="button"
          disabled={isRunning || isTranscribing}
          onClick={toggleMic}
          title={isRecording ? 'Stop recording & transcribe' : 'Record voice command (Whisper)'}
          aria-label={isRecording ? 'Stop recording' : 'Start voice recording'}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition disabled:opacity-50 ${
            isRecording
              ? 'bg-red-50 text-[#DC2626] ring-1 ring-red-200'
              : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]'
          }`}
        >
          {isTranscribing ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#111827]" />
          ) : isRecording ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        <button
          type="submit"
          disabled={isRunning || isTranscribing || !query.trim()}
          title="Run query"
          aria-label="Run query"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#111827] text-white transition hover:bg-[#1F2937] disabled:cursor-not-allowed disabled:bg-[#E2E8F0] disabled:text-[#94A3B8]"
        >
          {isRunning ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUp className="h-4 w-4" />
          )}
        </button>
      </div>
      {micError && (
        <p role="alert" className="mt-1.5 px-3 text-[11px] text-[#DC2626]">
          {micError}
        </p>
      )}
    </form>
  );
}
