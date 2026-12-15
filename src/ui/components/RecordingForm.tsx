// Development only: stores a finished recording, then asks for the true heart rate (T4.14).
import { useEffect, useState } from 'preact/hooks';
import '@ui/styles/debug.css';
import { labelRecording, saveRecording, type Recording } from '@services/devRecorder';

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
    try {
      await labelRecording(id, {
        refBpm: bpm ? Number(bpm) : null,
        refDevice: bpm ? String(form.get('refDevice')) : '',
        condition: String(form.get('condition')),
      });
      setMessage('Details saved. Tap "Start camera" for the next recording.');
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
              <option value="oximeter">Pulse oximeter</option>
              <option value="watch">Watch</option>
              <option value="counted">Counted by hand</option>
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
          <button type="submit">Save details</button>
        </form>
      )}
    </section>
  );
}
