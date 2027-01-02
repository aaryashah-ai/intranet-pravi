/** Practice mode only: invented answers, so that testers reach the next page with one click. */
import { removeFile, saveAnswer, uploadFile, type OwnAnswer } from "@/shared/api/my-onboarding";
import { addDays, today } from "@/shared/lib/format";

const BY_FIELD: Record<string, string> = {
  name: "Test Person",
  date_of_birth: "1997-05-14",
  phone: "+91 90000 00001",
  address: "12 Test Road, Ahmedabad 380001",
  emergency_contact_name: "Test Contact",
  emergency_contact_relation: "Father",
  emergency_contact_phone: "+91 90000 00002",
  blood_group: "O+",
  wedding_date: "2022-02-11",
};

function sampleValue(row: OwnAnswer) {
  if (row.value) return row.value;
  if (row.fills && BY_FIELD[row.fills]) return BY_FIELD[row.fills];
  if (row.kind === "choice") return row.choices[0];
  if (row.kind === "date") return addDays(today(), 30);
  if (row.kind === "phone") return BY_FIELD.phone;
  return "Test answer";
}

/** A picture that says which document it stands for. */
async function samplePicture(label: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 560;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = "#1a2340";
  pen.font = "600 40px sans-serif";
  pen.fillText(label, 60, 120, canvas.width - 120);
  pen.font = "26px sans-serif";
  pen.fillText("Test document, not real", 60, 175);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return new File([blob!], `test-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.png`, { type: "image/png" });
}

/** Whether the button has something to do for this question. Optional documents stay empty. */
export const wantsSample = (row: OwnAnswer) =>
  row.can_change && (!row.is_corrected || !(row.value || row.files.length || row.later_on)) && (row.kind !== "file" || row.is_required);

export async function fillSample(row: OwnAnswer) {
  if (row.kind !== "file") return saveAnswer(row.id, { value: sampleValue(row) });
  if (row.files.length >= row.max_files) await removeFile(row.id, row.files[0].id);
  return uploadFile(row.id, await samplePicture(row.label));
}
