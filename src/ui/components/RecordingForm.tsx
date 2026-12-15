// Development only: stores a finished recording, then asks for the true heart rate (T4.14).
import { useEffect, useState } from 'preact/hooks';
import '@ui/styles/debug.css';
import { labelRecording, saveRecording, type Recording } from '@services/devRecorder';

const REFERENCES = {
  oximeter: 'Pulse oximeter',
  'blood-pressure-monitor': 'Blood pressure monitor',
  'chest-strap': 'Chest strap',
  watch: 'Watch',
  counted: 'Counted by hand',
};
const SKIN_TONES = {
  '': 'Not given',
  I: 'I: always burns, never tans',
  II: 'II: usually burns, tans little',
  III: 'III: sometimes burns, tans evenly',
  IV: 'IV: rarely burns, tans easily',
  V: 'V: very rarely burns, brown skin',
  VI: 'VI: never burns, dark brown or black skin',
};

/** Fields that stay the same for the next recording, until the page is closed. */
const REMEMBERED = ['person', 'skinTone', 'refDevice'] as const;
const remembered = (name: (typeof REMEMBERED)[number]) =>
  sessionStorage.getItem(`recording.${name}`) ?? undefined;

export function RecordingForm({ recording }: { recording: Recording }) {
  const [id, setId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function save() {
    setFailed(false);
    setMessage('Saving recording…');
    try {
      setId(await saveRecording(recording));
      setMessage('Recording saved. Add your real heart rate if you know it:');
    } catch (e) {
      setFailed(true);
      setMessage(`Not saved: ${(e as Error).message}`);
    }
  }

  useEffect(() => {
    setId(null);
    void save();
  }, [recording]);

  async function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!id) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const bpm = form.get('refBpm');
    const person = form.get('person');
    for (const name of REMEMBERED) {
      sessionStorage.setItem(`recording.${name}`, String(form.get(name)));
    }
    try {
      await labelRecording(id, {
        refBpm: bpm ? Number(bpm) : null,
        refDevice: bpm ? String(form.get('refDevice')) : '',
        condition: String(form.get('condition')),
        person: person ? Number(person) : null,
        skinTone: String(form.get('skinTone')),
      });
      setMessage('Details saved.');
    } catch (e) {
      setMessage(`Details not saved: ${(e as Error).message}`);
    }
  }

  return (
    <section class="debug-recording">
      <p role="status">{message}</p>
      {failed && (
        <button type="button" onClick={() => void save()}>
          Try again
        </button>
      )}
      {id && (
        <form key={id} onSubmit={(e) => void onSubmit(e)}>
          <label>
            Real heart rate (BPM)
            <input name="refBpm" type="number" inputMode="numeric" min="30" max="240" />
          </label>
          <label>
            Measured with
            <select name="refDevice">
              <Options of={REFERENCES} chosen={remembered('refDevice')} />
            </select>
          </label>
          <label>
            Situation
            <select name="condition">
              <option value="rest">At rest</option>
              <option value="post-exercise">After exercise</option>
              <option value="bad-motion">Moving on purpose</option>
              <option value="bad-pressure">Pressing too hard on purpose</option>
            </select>
          </label>
          <label>
            Person number (1 is you, never a name)
            <input
              name="person"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              defaultValue={remembered('person')}
            />
          </label>
          <label>
            Skin type
            <select name="skinTone">
              <Options of={SKIN_TONES} chosen={remembered('skinTone')} />
            </select>
          </label>
          <button type="submit">Save details</button>
        </form>
      )}
    </section>
  );
}

function Options(props: { of: Record<string, string>; chosen: string | undefined }) {
  return (
    <>
      {Object.entries(props.of).map(([value, label]) => (
        <option key={value} value={value} selected={value === props.chosen}>
          {label}
        </option>
      ))}
    </>
  );
}
