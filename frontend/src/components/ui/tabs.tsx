import { Tabs as MantineTabs, type TabsProps, type TabsListProps, type TabsPanelProps, type TabsTabProps } from '@mantine/core';
import { cn } from '@/lib/utils';
export function Tabs({ onValueChange, ...props }: Omit<TabsProps, 'onChange'> & { onValueChange?: (value: string) => void }) {
  return <MantineTabs variant="pills" keepMounted={false} onChange={value => { if (value !== null) onValueChange?.(value); }} {...props} />;
}
export function TabsList({ className, ...props }: TabsListProps) { return <MantineTabs.List className={cn('rounded-lg bg-muted p-1', className)} {...props} />; }
export function TabsTrigger({ classNames, ...props }: TabsTabProps) {
  const mergedClassNames =
    typeof classNames === 'function'
      ? classNames
      : {
          ...classNames,
          tab: cn('!justify-center text-center', classNames?.tab),
          tabLabel: cn('inline-flex items-center justify-center', classNames?.tabLabel),
        };
  return <MantineTabs.Tab classNames={mergedClassNames} {...props} />;
}
export function TabsContent({ className, ...props }: TabsPanelProps) { return <MantineTabs.Panel className={cn('mt-2', className)} {...props} />; }
