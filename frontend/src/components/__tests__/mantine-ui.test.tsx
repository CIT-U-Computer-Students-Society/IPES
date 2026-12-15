import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ThemeProvider } from '../theme-provider';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogTitle, AlertDialogTrigger } from '../ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';
import { Badge } from '../ui/badge';
import { RadioGroup, RadioGroupCard } from '../ui/radio-group';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '../ui/form';

function RoleSelect({ disabled = false }: { disabled?: boolean }) {
  const [role, setRole] = useState('');
  return <>
    <Select value={role} onValueChange={setRole} disabled={disabled}>
      <SelectTrigger id="role"><SelectValue placeholder="Choose role" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="admin">Admin</SelectItem>
        <SelectItem value="blocked" disabled>Unavailable</SelectItem>
        <SelectItem value="member">Member</SelectItem>
      </SelectContent>
    </Select>
    <output aria-label="Selected role">{role}</output>
  </>;
}
const schema = z.object({ name: z.string().min(1, 'Name is required') });
function ValidatedForm({ save }: { save: (data: z.infer<typeof schema>) => void }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: '' } });
  return <Form {...form}><form onSubmit={form.handleSubmit(save)}>
    <FormField control={form.control} name="name" render={({ field }) => <FormItem>
      <FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage />
    </FormItem>} />
    <Button type="submit">Save form</Button>
  </form></Form>;
}
function mount(children: React.ReactNode) { return render(<ThemeProvider>{children}</ThemeProvider>); }
beforeEach(() => { localStorage.clear(); document.documentElement.classList.remove('dark'); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Mantine shared UI migration', () => {
  it('selects using the keyboard and skips disabled options', async () => {
    mount(<RoleSelect />);
    const input = screen.getByPlaceholderText('Choose role');
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'ArrowDown', code: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown', code: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    await waitFor(() => expect(screen.getByLabelText('Selected role')).toHaveTextContent('member'));
    expect(input).toHaveValue('Member');
  });

  it('prevents opening a disabled select', () => {
    mount(<RoleSelect disabled />);
    const input = screen.getByPlaceholderText('Choose role');
    expect(input).toBeDisabled();
    fireEvent.click(input);
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('supports selects inside a named modal and returns focus after Escape', async () => {
    mount(<Dialog><DialogTrigger asChild><Button>Manage member</Button></DialogTrigger>
      <DialogContent><DialogTitle>Membership</DialogTitle><RoleSelect /></DialogContent></Dialog>);
    const trigger = screen.getByRole('button', { name: 'Manage member' });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Membership' });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.click(screen.getByPlaceholderText('Choose role'));
    fireEvent.click(await screen.findByRole('option', { name: 'Member' }));
    expect(screen.getByLabelText('Selected role')).toHaveTextContent('member');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('focuses cancellation first and does not execute a destructive action when canceled', async () => {
    const remove = vi.fn();
    mount(<AlertDialog><AlertDialogTrigger asChild><Button>Remove member</Button></AlertDialogTrigger>
      <AlertDialogContent><AlertDialogTitle>Confirm removal</AlertDialogTitle>
        <AlertDialogCancel>Cancel removal</AlertDialogCancel><AlertDialogAction onClick={remove}>Confirm</AlertDialogAction>
      </AlertDialogContent></AlertDialog>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove member' }));
    await screen.findByRole('dialog', { name: 'Confirm removal' });
    const cancel = screen.getByRole('button', { name: 'Cancel removal' });
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.click(cancel);
    expect(remove).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps a confirmation open when its action prevents dismissal', async () => {
    mount(<AlertDialog defaultOpen><AlertDialogContent><AlertDialogTitle>Check code</AlertDialogTitle>
      <AlertDialogAction onClick={event => event.preventDefault()}>Validate code</AlertDialogAction>
    </AlertDialogContent></AlertDialog>);
    fireEvent.click(await screen.findByRole('button', { name: 'Validate code' }));
    expect(screen.getByRole('dialog', { name: 'Check code' })).toBeInTheDocument();
  });

  it('skips disabled menu actions and invokes the selected action once', async () => {
    const selected = vi.fn();
    const blocked = vi.fn();
    mount(<DropdownMenu><DropdownMenuTrigger asChild><Button>Actions</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end"><DropdownMenuItem disabled onClick={blocked}>Unavailable action</DropdownMenuItem>
        <DropdownMenuItem onClick={selected}>Export data</DropdownMenuItem>
      </DropdownMenuContent></DropdownMenu>);
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    const disabled = await screen.findByRole('menuitem', { name: 'Unavailable action' });
    fireEvent.click(disabled);
    expect(blocked).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export data' }));
    expect(selected).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('forces light mode even when a saved dark theme exists in localStorage', () => {
    localStorage.setItem('theme', 'dark');
    mount(<div>Light only</div>);
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'light');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('keeps React Hook Form refs, labels, and Zod validation connected', async () => {
    const save = vi.fn();
    mount(<ValidatedForm save={save} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ava' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ name: 'Ava' }, expect.anything()));
  });

  it('selects rating cards with visible checked state and preserves disabled ratings', () => {
    function Ratings() {
      const [rating, setRating] = useState('1');
      return <RadioGroup value={rating} onValueChange={setRating} aria-label="Teamwork">
        <RadioGroupCard value="1">Poor</RadioGroupCard>
        <RadioGroupCard value="4">Good</RadioGroupCard>
        <RadioGroupCard value="5" disabled>Excellent</RadioGroupCard>
      </RadioGroup>;
    }
    mount(<Ratings />);
    fireEvent.click(screen.getByRole('radio', { name: 'Good' }));
    expect(screen.getByRole('radio', { name: 'Good' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Good' })).toHaveAttribute('data-checked');
    expect(screen.getByRole('radio', { name: 'Poor' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Excellent' }));
    expect(screen.getByRole('radio', { name: 'Good' })).toBeChecked();
  });

  it('keeps tab label content inline and omits the close button and pr-8 padding on AlertDialog', async () => {
    mount(
      <>
        <Tabs defaultValue="requests">
          <TabsList>
            <TabsTrigger value="requests">
              Join Requests
              <Badge variant="destructive" className="ml-2 inline-flex">1</Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <AlertDialog defaultOpen>
          <AlertDialogContent>
            <AlertDialogTitle>Release Results</AlertDialogTitle>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction>Confirm</AlertDialogAction>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
    const tab = screen.getByRole('tab', { name: /Join Requests/ });
    const tabLabel = tab.querySelector('.mantine-Tabs-tabLabel');
    expect(tabLabel).toHaveClass('inline-flex', 'items-center');
    const dialog = await screen.findByRole('dialog', { name: 'Release Results' });
    expect(dialog.querySelector('button[aria-label="Close"]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Release Results' })).not.toHaveClass('pr-8');
  });
});
