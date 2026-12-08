import { router, Stack } from 'expo-router';

import { ProfileForm } from '@/components/ProfileForm';
import { useI18n } from '@/i18n';

export default function EditProfile() {
  const { d } = useI18n();
  return (
    <>
      <Stack.Screen options={{ title: d.setup.editTitle }} />
      <ProfileForm mode="edit" onDone={() => router.back()} />
    </>
  );
}
