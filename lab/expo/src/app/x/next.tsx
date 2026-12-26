import { useEffect } from 'react';
import { screens, useArrival } from '../../core/bus';
import { Center, Txt } from '../../core/ui';

const arrived = () => screens.there?.();

export default function Next() {
  useEffect(() => { screens.ready?.(); }, []);
  useArrival(arrived);
  return <Center><Txt size={22} bold>One screen further</Txt><Txt dim>Pushed by the system’s navigation controller.</Txt></Center>;
}
