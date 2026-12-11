import { redirect } from 'next/navigation';

// The Admin Panel is now System Administration in the sidebar (one link per section);
// the old address opens its first section.
export default function AdminSettingsIndex() {
    redirect('/admin-settings/admin-general');
}
