import { Button, Paragraph } from 'suomifi-ui-components';
import { useTranslation } from 'next-export-i18n';
import { ToastProvider, useToasts } from './ToastProvider';

// Any view in the app shows toasts like this
const ExampleView = () => {
  const { t } = useTranslation();
  const { showToast } = useToasts();

  return (
    <>
      <Paragraph mb="s">
        {t('toast.reference_implementation.instructions')}
      </Paragraph>
      <Button
        onClick={() =>
          showToast(t('toast.reference_implementation.toast_text'))
        }
      >
        {t('toast.reference_implementation.show_toast_button_text')}
      </Button>
    </>
  );
};

// In a real app, ToastProvider wraps the whole app once, e.g. in _app or the
// root layout. It wraps only the example here for demonstration purposes.
const ToastExample = () => {
  const { t } = useTranslation();

  return (
    <ToastProvider
      closeText={t('toast.reference_implementation.close_button_text')}
    >
      <ExampleView />
    </ToastProvider>
  );
};

export default ToastExample;
