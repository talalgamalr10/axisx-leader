import { feedback } from '@/app/actions';
export default function Feedback({ kind }: { kind: string }) {
  return (
    <span className="fb">
      <form action={feedback}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="useful" value="1" /><button className="ghost sm" title="مفيد" aria-label="مفيد">👍</button></form>
      <form action={feedback}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="useful" value="0" /><button className="ghost sm" title="مش مفيد" aria-label="مش مفيد">👎</button></form>
    </span>
  );
}
