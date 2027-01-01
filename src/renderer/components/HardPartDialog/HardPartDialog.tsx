import { useState } from 'react';
import { Input, Modal } from 'antd';

interface Props {
  title: string;
  okText: string;
  initialName: string;
  onSave: (name: string) => void;
  onClose: () => void;
}

/** Asks what to call a hard part. */
export function HardPartDialog({
  title,
  okText,
  initialName,
  onSave,
  onClose,
}: Props) {
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();
  const save = () => {
    if (trimmed) {
      onSave(trimmed);
    }
  };

  return (
    <Modal
      open
      title={title}
      okText={okText}
      okButtonProps={{ disabled: !trimmed }}
      onOk={save}
      onCancel={onClose}
    >
      <Input
        autoFocus
        aria-label="Name"
        data-testid="hard-part-name"
        maxLength={80}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onPressEnter={save}
      />
    </Modal>
  );
}
