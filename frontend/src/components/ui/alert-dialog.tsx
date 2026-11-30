import * as AlertDialog from "@radix-ui/react-alert-dialog";
export function DeleteDialog({
  name,
  onDelete,
  disabled,
  action = "Delete",
  description = "You can undo this deletion for eight seconds or restore the record from Recently deleted.",
}: {
  name: string;
  onDelete: () => void;
  disabled: boolean;
  action?: string;
  description?: string;
}) {
  const descriptionLabel = action.endsWith(name) ? action : action + " " + name;
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <button
          className="liquid-glass"
          disabled={disabled}
          aria-label={descriptionLabel}
        >
          {action}
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="overlay" />
        <AlertDialog.Content className="dialog liquid-glass">
          <AlertDialog.Title asChild>
            <h3>{descriptionLabel}?</h3>
          </AlertDialog.Title>
          <AlertDialog.Description>{description}</AlertDialog.Description>
          <div className="row">
            <AlertDialog.Cancel asChild>
              <button className="liquid-glass">Cancel</button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <button className="liquid-glass rejected" onClick={onDelete}>
                {action}
              </button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
