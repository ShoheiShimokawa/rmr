import { useId, useState } from "react";
import { CircularProgress, TextField } from "@mui/material";
import { CustomDialog } from "../ui/CustomDialog";
import { PrimaryButton } from "../ui/PrimaryButton";

const MIN_DATE = "1900-01-01";

/** 端末の時間帯での日付を、日付入力欄の値(yyyy-MM-dd)にします。 */
export const toDateInputValue = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const isValidReadDate = (value) =>
  !!value && value >= MIN_DATE && value <= toDateInputValue(new Date());

export const readDateParams = (value) => ({
  readDate: value,
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

export const ReadDateField = ({ value, onChange, disabled }) => {
  const id = useId();
  const invalid = !isValidReadDate(value);
  return (
    <TextField
      id={id}
      type="date"
      label="読み終えた日"
      lang="ja"
      size="small"
      margin="dense"
      fullWidth
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      error={invalid}
      helperText={invalid ? "今日までの日付を選んでください" : undefined}
      InputLabelProps={{ shrink: true }}
      inputProps={{ min: MIN_DATE, max: toDateInputValue(new Date()) }}
    />
  );
};

/** 読み終えた日を選んで保存する小さな窓。onSaveが終わるまで保存は押せない。 */
export const ReadDateDialog = ({ initialDate, onClose, onSave }) => {
  const [value, setValue] = useState(
    () => initialDate ?? toDateInputValue(new Date())
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    // 窓を開いた側のフォームへ送信が伝わらないようにする
    event.stopPropagation();
    setSaving(true);
    try {
      await onSave(value);
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomDialog open title="読み終えた日を選ぶ" onClose={onClose} width="360px">
      <form onSubmit={handleSubmit} noValidate>
        <ReadDateField value={value} onChange={setValue} />
        <div className="flex justify-end mt-3">
          <PrimaryButton
            type="submit"
            lang="ja"
            disabled={saving || !isValidReadDate(value)}
            sx={{ width: "120px" }}
          >
            {saving ? (
              <CircularProgress size={20} sx={{ color: "background.default" }} />
            ) : (
              "保存"
            )}
          </PrimaryButton>
        </div>
      </form>
    </CustomDialog>
  );
};
