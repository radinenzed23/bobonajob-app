import { Field } from "@/components/ui";
import { PACKAGES } from "@/lib/format";

type C = Partial<{ name: string | null; email: string | null; phone: string | null; business_name: string | null; trade: string | null; area: string | null; package: string | null; monthly_fee_cad: number | null; budget_cap_cad: number | null }>;

export function ClientFields({ c = {} }: { c?: C }) {
  return (
    <>
      <Field label="Business name"><input name="business" defaultValue={c.business_name ?? ""} className="input" required /></Field>
      <Field label="Owner's name"><input name="name" defaultValue={c.name ?? ""} className="input" /></Field>
      <Field label="Email"><input name="email" type="email" defaultValue={c.email ?? ""} className="input" required /></Field>
      <Field label="Phone"><input name="phone" defaultValue={c.phone ?? ""} className="input" /></Field>
      <Field label="Trade"><input name="trade" defaultValue={c.trade ?? ""} className="input" /></Field>
      <Field label="Service area"><input name="area" defaultValue={c.area ?? ""} className="input" placeholder="Etobicoke and Mississauga" /></Field>
      <Field label="Package">
        <select name="package" defaultValue={c.package ?? ""} className="input">
          <option value="">None yet</option>
          {Object.entries(PACKAGES).map(([k, p]) => <option key={k} value={k}>{p.name} (${p.fee})</option>)}
        </select>
      </Field>
      <Field label="Monthly fee (CAD)"><input name="monthly_fee" inputMode="numeric" defaultValue={c.monthly_fee_cad ?? ""} className="input" placeholder="Package price if empty" /></Field>
      <Field label="Monthly ad budget cap (CAD)"><input name="budget_cap" inputMode="numeric" defaultValue={c.budget_cap_cad ?? ""} className="input" /></Field>
    </>
  );
}
