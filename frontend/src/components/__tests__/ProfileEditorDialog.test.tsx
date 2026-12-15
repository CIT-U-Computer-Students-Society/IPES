import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Membership } from '@/hooks/useUsers';
import { ThemeProvider } from '../theme-provider';
import { ProfileEditorDialog } from '../ProfileEditorDialog';

const { updateProfile, user } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  user: {
    id: 1,
    first_name: 'Ava',
    last_name: 'Cruz',
    email: 'ava@example.com',
    memberships: [] as Membership[],
    display_picture: 'https://example.com/signed-avatar',
  },
}));

vi.mock('@/hooks/useUsers', () => ({
  useCurrentUser: () => ({ data: user, isLoading: false }),
  useUpdateCurrentUser: () => ({ mutate: updateProfile, isPending: false }),
}));
vi.mock('@/contexts/OrganizationContext', () => ({
  useOrganizationState: () => ({ activeOrganizationId: 1 }),
}));

describe('ProfileEditorDialog', () => {
  beforeEach(() => {
    updateProfile.mockClear();
    user.memberships = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
  });

  it('seeds cached profile data when opened and preserves edits across rerenders', async () => {
    const view = <ThemeProvider><ProfileEditorDialog><button>Open profile</button></ProfileEditorDialog></ThemeProvider>;
    const { rerender } = render(view);
    fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
    expect(screen.getByLabelText('First Name')).toHaveValue('Ava');
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Ana' } });
    rerender(view);
    expect(screen.getByLabelText('First Name')).toHaveValue('Ana');
    await saveProfile();
    expect(updateProfile).toHaveBeenCalledWith(
      { first_name: 'Ana', last_name: 'Cruz' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  async function saveProfile() {
    const save = screen.getByRole('button', { name: 'Save' });
    await act(async () => { fireEvent.click(save); });
  }

  const openEditor = () => {
    render(<ThemeProvider><ProfileEditorDialog><button>Open profile</button></ProfileEditorDialog></ThemeProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  };

  it('previews an image and submits the file with profile values', async () => {
    openEditor();
    const file = new File(['image'], 'avatar.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Profile picture'), { target: { files: [file] } });
    expect(await screen.findByAltText("Ava Cruz's profile picture")).toHaveAttribute('src', 'blob:preview');
    await saveProfile();
    expect(updateProfile).toHaveBeenCalledWith(
      { first_name: 'Ava', last_name: 'Cruz', display_picture: file }, expect.any(Object),
    );
  });

  it.each([
    new File(['bad'], 'avatar.svg', { type: 'image/svg+xml' }),
    new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }),
  ])('blocks invalid image uploads', async file => {
    openEditor();
    fireEvent.change(screen.getByLabelText('Profile picture'), { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await saveProfile();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('submits removal and restores the existing picture when edits are canceled', async () => {
    openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Remove picture' }));
    await saveProfile();
    expect(updateProfile).toHaveBeenCalledWith(
      expect.objectContaining({ display_picture: null }), expect.any(Object),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel profile edits' }));
    expect(await screen.findByAltText("Ava Cruz's profile picture")).toHaveAttribute('src', user.display_picture);
  });

  it('displays only the role when an organization membership has no assigned position or unit', () => {
    user.memberships = [{
      id: null,
      organization_id: 1,
      organization_name: 'CIT-U',
      unit_id: null,
      unit_name: null,
      position_id: null,
      position_name: null,
      position_rank: null,
      role: 'Admin',
      is_active: true,
    }];
    render(<ThemeProvider><ProfileEditorDialog><button>Open profile</button></ProfileEditorDialog></ThemeProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));

    const roleLine = screen.getByTitle('Admin');
    expect(roleLine).toHaveTextContent(/^Admin$/);
    expect(screen.queryByText(/null/i)).not.toBeInTheDocument();
  });

  it('displays role, position, and unit when assigned', () => {
    user.memberships = [{
      id: 7,
      organization_id: 1,
      organization_name: 'CIT-U',
      unit_id: 2,
      unit_name: 'Research Committee',
      position_id: 3,
      position_name: 'Chair',
      position_rank: 1,
      role: 'Admin',
      is_active: true,
    }];
    render(<ThemeProvider><ProfileEditorDialog><button>Open profile</button></ProfileEditorDialog></ThemeProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));

    const roleLine = screen.getByTitle('Admin • Chair in Research Committee');
    expect(roleLine).toHaveTextContent('Admin • Chair in Research Committee');
  });
});
