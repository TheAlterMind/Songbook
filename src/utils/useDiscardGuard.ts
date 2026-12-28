import { useRef } from 'react';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { confirmThen } from './notify';

/**
 * Asks before leaving a form with unsaved changes, whichever way it is left: Cancel, the Android Back button or a
 * gesture. Call the returned function right before navigating away after a save, so that does not ask.
 */
export function useDiscardGuard(dirty: boolean): () => void {
  const navigation = useNavigation<any>();
  const saved = useRef(false);

  usePreventRemove(dirty, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (saved.current) leave();
    else confirmThen('Discard changes?', 'What you typed has not been saved.', 'Discard', leave, 'Keep editing');
  });

  return () => {
    saved.current = true;
  };
}
