import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useSpinnerMutation } from "@/hooks/useSpinner";
import { useEffect, useState, useMemo, useReducer, useRef } from "react";
import {
  FileEdit,
  Plus,
  Search,
  MoreHorizontal,
  Copy,
  Edit,
  Trash2,
  GripVertical,
  Type,
  ListOrdered,
  AlignLeft,
  ToggleLeft,
  Star,
  Save,
  Send,
  Info,
  Archive,
} from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast as sonnerToast } from "@/lib/notifications";
import { formatApiError } from "@/lib/api";

import {
  useForms,
  useCreateForm,
  useUpdateForm,
  useDeleteForm,
  useDuplicateForm,
  useActivateForm,
  useDeactivateForm,
  useReleaseResults,
  useFormQuestions,
  useSyncFormQuestions,
  useFormCompletedCount,
  useFormRules,
  useCreateRule,
  useDeleteRule,
  useGenerateAssignments,
  type EvaluationForm,
  type EvaluationFormStatus,
  type Question,
  type AssignmentRule,
} from "@/hooks/useEvaluations";
import {
  useOrganizationUnits,
  usePositionTypes,
  type OrganizationUnit,
  type PositionType,
} from "@/hooks/useOrganizations";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import {
  formBuilderModalReducer,
  initialFormBuilderModal,
} from "./formBuilderReducer";

const questionTypes = [
  { id: "rating", name: "Rating Scale", icon: Star, description: "Numeric rating boundaries" },
  { id: "number", name: "Numeric Input", icon: ListOrdered, description: "Specific number value" },
  { id: "text", name: "Short Text", icon: Type, description: "Single line answer" },
  { id: "textarea", name: "Paragraph Response", icon: AlignLeft, description: "Detailed text answer" },
];

type LocalQuestion = Partial<Question> & { tempId?: string };

interface SortableQuestionItemProps {
  question: LocalQuestion;
  idx: number;
  isLocked: boolean;
  handleQuestionChange: <K extends keyof Question>(index: number, field: K, value: Question[K]) => void;
  handleRemoveQuestion: (index: number) => void;
}

const SortableQuestionItem = ({
  question,
  idx,
  isLocked,
  handleQuestionChange,
  handleRemoveQuestion,
}: SortableQuestionItemProps) => {
  const itemId = question.id || question.tempId || `idx-${idx}`;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: itemId,
    disabled: isLocked,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.3 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-start gap-3 p-4 rounded-lg border border-border bg-card hover:shadow-sm transition-shadow relative group ${isDragging ? 'shadow-lg border-primary/50' : ''}`}
    >
      <div
        {...attributes}
        {...listeners}
        className={`mt-2 ${isLocked ? "text-muted-foreground/30 cursor-not-allowed" : "cursor-move text-muted-foreground hover:text-foreground touch-none"}`}
      >
        <GripVertical className="w-5 h-5" />
      </div>
      <div className="flex-1 space-y-3">
        <div className="flex items-center gap-2 mb-2">
          <Badge variant="secondary" className="text-xs">
            {questionTypes.find(t => t.id === question.input_type)?.name || question.input_type}
          </Badge>
          <span className="text-xs text-muted-foreground">Order: {question.order}</span>
          {!question.id && <Badge variant="outline" className="text-xs text-blue-600 border-blue-200 bg-blue-50">Unsaved</Badge>}
        </div>

        <div className="grid gap-2">
          <Label>Question Text</Label>
          <Input
            value={question.text ?? ""}
            onChange={(e) => handleQuestionChange(idx, 'text', e.target.value)}
            placeholder="Type your question here..."
            disabled={isLocked}
            maxLength={500}
          />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-muted/30 p-3 rounded-md">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Weight</Label>
            <Input
              type="number"
              step="0.5"
              value={question.weight ?? ""}
              onChange={(e) => handleQuestionChange(idx, 'weight', parseFloat(e.target.value))}
              disabled={isLocked}
            />
          </div>
          {(question.input_type === 'rating' || question.input_type === 'number') && (
            <>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Min Value</Label>
                <Input
                  type="number"
                  value={question.min_value ?? ""}
                  onChange={(e) => handleQuestionChange(idx, 'min_value', parseInt(e.target.value, 10))}
                  disabled={isLocked}
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Max Value</Label>
                <Input
                  type="number"
                  value={question.max_value ?? ""}
                  onChange={(e) => handleQuestionChange(idx, 'max_value', parseInt(e.target.value, 10))}
                  disabled={isLocked}
                />
              </div>
            </>
          )}
          <div className="flex items-center pt-5 pl-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(question.is_required)}
                onChange={(e) => handleQuestionChange(idx, 'is_required', e.target.checked)}
                disabled={isLocked}
                className="rounded border-gray-300 text-primary shadow-sm focus:border-primary focus:ring focus:ring-primary focus:ring-opacity-50"
              />
              Required Field
            </label>
          </div>
        </div>
      </div>
      <div className="absolute right-4 top-4 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          className="text-destructive h-8 w-8"
          onClick={() => handleRemoveQuestion(idx)}
          disabled={isLocked}
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

const getStatusColor = (status: EvaluationFormStatus) => {
  if (status === "Released") return "bg-purple-100 text-purple-700";
  if (status === "Active") return "bg-green-100 text-green-700";
  return "bg-yellow-100 text-yellow-700";
};

const getStatusText = (status: EvaluationFormStatus) => {
  if (status === "Released") return "Results Released";
  if (status === "Active") return "Active";
  return "Draft";
};

const AdminFormBuilder = () => {
  const toast = ({ title, description, variant }: { title: string; description?: string; variant?: string }) => {
    if (variant === "destructive") {
      sonnerToast.error(title, { description });
    } else {
      sonnerToast.success(title, { description });
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("forms");
  const [modal, dispatchModal] = useReducer(formBuilderModalReducer, initialFormBuilderModal);

  // Store ID + optional optimistic fallback for freshly created/duplicated forms
  const [selectedFormId, setSelectedFormId] = useState<number | null>(null);
  const [createdFallbackForm, setCreatedFallbackForm] = useState<EvaluationForm | null>(null);

  const { activeOrganizationId } = useOrganizationState();

  // Edit Details State (scoped to selected form ID so switching forms resets automatically)
  const [editingDetailsFormId, setEditingDetailsFormId] = useState<number | null>(null);
  const [editFormData, setEditFormData] = useState({
    title: '',
    description: '',
    start_date: '',
    end_date: '',
  });

  // Questions Draft Buffer (scoped to selected form ID; falls back to server formQuestions)
  const [draftQuestionsState, setDraftQuestionsState] = useState<{
    formId: number;
    questions: LocalQuestion[];
  } | null>(null);

  // API Hooks
  const { data: forms = [], isLoading: formsLoading } = useForms();
  const createFormMutation = useSpinnerMutation(useCreateForm());
  const updateFormMutation = useSpinnerMutation(useUpdateForm());
  const deleteFormMutation = useSpinnerMutation(useDeleteForm());
  const duplicateFormMutation = useSpinnerMutation(useDuplicateForm());
  const activateFormMutation = useSpinnerMutation(useActivateForm());
  const deactivateFormMutation = useSpinnerMutation(useDeactivateForm());
  const releaseResultsMutation = useSpinnerMutation(useReleaseResults());
  const syncQuestionsMutation = useSyncFormQuestions();
  const draft = useSpinnerMutation(syncQuestionsMutation);

  // Derive selectedForm directly from server cache so status/title updates never go stale
  const selectedForm = useMemo(() => {
    if (selectedFormId === null) return null;
    const fromCache = forms.find((f) => f.id === selectedFormId);
    if (fromCache) return fromCache;
    return createdFallbackForm?.id === selectedFormId ? createdFallbackForm : null;
  }, [forms, selectedFormId, createdFallbackForm]);

  const isFormActive = selectedForm?.status === "Active";
  const isFormReleased = selectedForm?.status === "Released";
  const isFormDraft = selectedForm?.status === "Draft";
  const isBuilderLocked = Boolean(selectedForm && !isFormDraft);

  const { data: formQuestions = [], isLoading: questionsLoading } = useFormQuestions(selectedForm?.id || 0);
  const { data: completedCountData } = useFormCompletedCount(selectedForm?.id || 0);
  const completedAssignmentCount = completedCountData?.completed_count || 0;

  // Assignment Rules hooks
  const { data: formRules = [], isLoading: rulesLoading } = useFormRules(selectedForm?.id || 0);
  const createRuleMutation = useSpinnerMutation(useCreateRule());
  const deleteRuleMutation = useDeleteRule();
  const generateMutation = useSpinnerMutation(useGenerateAssignments());

  const { data: units = [] } = useOrganizationUnits();
  const { data: positions = [] } = usePositionTypes();

  const [deletingRuleIds, setDeletingRuleIds] = useState<Set<number>>(() => new Set());
  const selectedFormIdRef = useRef<number | null>(selectedFormId);
  useEffect(() => {
    selectedFormIdRef.current = selectedFormId;
  }, [selectedFormId]);
  const draftRevisionRef = useRef(0);
  const [newRule, setNewRule] = useState<{
    evaluator_unit: number | null;
    evaluator_position: number | null;
    evaluatee_unit: number | null;
    evaluatee_position: number | null;
    exclude_self: boolean;
  }>({
    evaluator_unit: null,
    evaluator_position: null,
    evaluatee_unit: null,
    evaluatee_position: null,
    exclude_self: true,
  });

  const isEditingDetails = Boolean(selectedForm && editingDetailsFormId === selectedForm.id);
  const setIsEditingDetails = (editing: boolean) => {
    setEditingDetailsFormId(editing && selectedForm ? selectedForm.id : null);
  };

  const localQuestions: LocalQuestion[] =
    selectedForm && draftQuestionsState?.formId === selectedForm.id
      ? draftQuestionsState.questions
      : formQuestions;

  const setLocalQuestions = (
    updater: LocalQuestion[] | ((prev: LocalQuestion[]) => LocalQuestion[])
  ) => {
    if (!selectedForm) return;
    const formId = selectedForm.id;
    draftRevisionRef.current += 1;
    setDraftQuestionsState((prev) => {
      const current = prev && prev.formId === formId ? prev.questions : formQuestions;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { formId, questions: next };
    });
  };

  const selectForm = (form: EvaluationForm, tab: string = "builder") => {
    selectedFormIdRef.current = form.id;
    draftRevisionRef.current += 1;
    draft.reset();
    setCreatedFallbackForm(form);
    setSelectedFormId(form.id);
    setEditingDetailsFormId(null);
    setDraftQuestionsState(null);
    setActiveTab(tab);
  };

  const filteredForms = forms.filter((f) =>
    f.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Authoritative question count for Assignments tab (never depends on Builder seeding)
  const serverQuestionCount = selectedForm
    ? (formQuestions.length > 0 ? formQuestions.length : (selectedForm.questions?.length ?? 0))
    : 0;

  const hasQuestionChanges = () => {
    if (localQuestions.length !== formQuestions.length) return true;
    for (let i = 0; i < localQuestions.length; i += 1) {
      const local = localQuestions[i];
      if (!local.id) return true;
      const original = formQuestions.find((q) => q.id === local.id);
      if (!original) return true;
      if (local.text !== original.text) return true;
      if (local.weight !== original.weight) return true;
      if (local.min_value !== original.min_value) return true;
      if (local.max_value !== original.max_value) return true;
      if (local.input_type !== original.input_type) return true;
      if (local.is_required !== original.is_required) return true;
      if ((local.order ?? i + 1) !== original.order) return true;
    }
    return false;
  };

  const buildSyncPayload = () =>
    localQuestions.map((q, idx) => ({
      ...(q.id ? { id: q.id } : {}),
      text: q.text ?? "",
      input_type: (q.input_type ?? "rating") as Question["input_type"],
      order: idx + 1,
      weight: q.weight ?? null,
      is_required: q.is_required ?? true,
      min_value: q.min_value ?? null,
      max_value: q.max_value ?? null,
    }));

  // Form Actions
  const handleCreateForm = async () => {
    if (modal.kind !== "create") return;
    if (!modal.title.trim()) {
      toast({ title: "Validation Error", description: "Title is required", variant: "destructive" });
      return;
    }
    if (!activeOrganizationId) {
      toast({ title: "No Organization Selected", description: "Please select an organization first.", variant: "destructive" });
      return;
    }
    try {
      const res = await createFormMutation.mutateAsync({
        title: modal.title.trim(),
        description: modal.description,
        organization_id: activeOrganizationId,
        start_date: new Date().toISOString().split('T')[0],
        end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      });
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Form Created", description: "Successfully created new form." });
      selectForm(res, "builder");
    } catch (e: unknown) {
      toast({ title: "Error Creating Form", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleDeleteForm = async () => {
    if (modal.kind !== "delete") return;
    const target = modal.form;
    try {
      await deleteFormMutation.mutateAsync(target.id);
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Form Deleted", description: `"${target.title}" has been permanently deleted.` });
      if (selectedForm?.id === target.id) {
        setSelectedFormId(null);
        setCreatedFallbackForm(null);
        setActiveTab("forms");
      }
    } catch (e: unknown) {
      toast({ title: "Error Deleting Form", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleDuplicateForm = async (goToNew: boolean) => {
    if (modal.kind !== "duplicate") return;
    const target = modal.form;
    try {
      const newForm = await duplicateFormMutation.mutateAsync(target.id);
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Form Duplicated", description: `"${target.title} (Copy)" created.` });
      if (goToNew && newForm) {
        selectForm(newForm, "builder");
      }
    } catch (e: unknown) {
      toast({ title: "Error Duplicating Form", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleActivateForm = async () => {
    if (!selectedForm) return;
    if (localQuestions.some((q) => !q.text || q.text.trim() === '')) {
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Validation Error", description: "Question text cannot be empty.", variant: "destructive" });
      return;
    }

    if (completedAssignmentCount > 0 && hasQuestionChanges()) {
      dispatchModal({ type: "OPEN_ACTIVATE_WARNING" });
      return;
    }

    await performActivateForm();
  };

  const performActivateForm = async () => {
    if (!selectedForm) return;
    const targetFormId = selectedForm.id;
    const saveRevision = draftRevisionRef.current;
    try {
      if (hasQuestionChanges()) {
        const synced = await syncQuestionsMutation.mutateAsync({
          formId: targetFormId,
          questions: buildSyncPayload(),
        });
        if (selectedFormIdRef.current === targetFormId && draftRevisionRef.current === saveRevision) {
          setDraftQuestionsState({ formId: targetFormId, questions: synced.questions });
        }
      }

      await activateFormMutation.mutateAsync(targetFormId);
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Form Activated", description: "Questions saved and form is now ready for assignments." });
    } catch (e: unknown) {
      toast({ title: "Error Activating Form", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleDeactivateForm = async () => {
    if (!selectedForm) return;
    try {
      await deactivateFormMutation.mutateAsync(selectedForm.id);
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Form Deactivated", description: "This form is closed for new assignments." });
    } catch (e: unknown) {
      toast({ title: "Error Deactivating Form", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleReleaseResults = async () => {
    if (modal.kind !== "release") return;
    const target = modal.form;
    try {
      await releaseResultsMutation.mutateAsync(target.id);
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Results Released", description: "Evaluations are now visible to evaluatees." });
    } catch (e: unknown) {
      toast({ title: "Error Releasing Results", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleOpenEditDetails = () => {
    if (!selectedForm || isFormReleased) return;
    setEditFormData({
      title: selectedForm.title,
      description: selectedForm.description ?? '',
      start_date: selectedForm.start_date,
      end_date: selectedForm.end_date,
    });
    setIsEditingDetails(true);
  };

  const handleSaveDetails = async () => {
    if (!selectedForm) return;
    if (!editFormData.title.trim()) {
      toast({ title: "Validation Error", description: "Title cannot be empty.", variant: "destructive" });
      return;
    }
    try {
      await updateFormMutation.mutateAsync({ id: selectedForm.id, data: editFormData });
      setIsEditingDetails(false);
      toast({ title: "Details Saved", description: "Form details updated successfully." });
    } catch (e: unknown) {
      toast({ title: "Error Saving Details", description: formatApiError(e), variant: "destructive" });
    }
  };

  // Assignment Rule Actions
  const handleAddRule = async () => {
    if (!selectedForm || isFormReleased) return;
    const isDuplicate = formRules.some((r) =>
      r.evaluator_unit === newRule.evaluator_unit &&
      r.evaluator_position === newRule.evaluator_position &&
      r.evaluatee_unit === newRule.evaluatee_unit &&
      r.evaluatee_position === newRule.evaluatee_position
    );
    if (isDuplicate) {
      toast({ title: "Duplicate Rule", description: "An identical rule already exists for this form.", variant: "destructive" });
      return;
    }
    try {
      await createRuleMutation.mutateAsync({ form_id: selectedForm.id, ...newRule });
      setNewRule({
        evaluator_unit: null,
        evaluator_position: null,
        evaluatee_unit: null,
        evaluatee_position: null,
        exclude_self: true,
      });
      toast({ title: "Rule Added" });
    } catch (e: unknown) {
      toast({ title: "Error Adding Rule", description: formatApiError(e), variant: "destructive" });
    }
  };

  const handleDeleteRule = async (rule: AssignmentRule) => {
    if (!selectedForm || isFormReleased) return;
    setDeletingRuleIds((prev) => new Set(prev).add(rule.id));
    try {
      await deleteRuleMutation.mutateAsync({ id: rule.id, form_id: selectedForm.id });
      toast({ title: "Rule Removed" });
    } catch (e: unknown) {
      toast({ title: "Error Removing Rule", description: formatApiError(e), variant: "destructive" });
    } finally {
      setDeletingRuleIds((prev) => {
        if (!prev.has(rule.id)) return prev;
        const next = new Set(prev);
        next.delete(rule.id);
        return next;
      });
    }
  };

  const handleGenerateAssignments = async () => {
    if (!selectedForm) return;
    try {
      const res = await generateMutation.mutateAsync(selectedForm.id);
      if (res.created === 0) {
        toast({ title: "Already Up to Date", description: "All assignments for this form already exist. No new assignments were created." });
      } else {
        toast({ title: "Assignments Generated", description: `${res.created} new assignment(s) created.` });
      }
    } catch (e: unknown) {
      toast({ title: "Error Generating Assignments", description: formatApiError(e), variant: "destructive" });
    }
  };

  const ruleLabel = (rule: AssignmentRule) => {
    const ev = `${rule.evaluator_unit_name ?? 'Any Unit'} / ${rule.evaluator_position_name ?? 'Any Position'}`;
    const ee = `${rule.evaluatee_unit_name ?? 'Any Unit'} / ${rule.evaluatee_position_name ?? 'Any Position'}`;
    return `[${ev}] → [${ee}]`;
  };

  // Question Actions
  const handleAddQuestion = (type: string) => {
    if (isBuilderLocked) return;
    const nextOrder = localQuestions.length + 1;
    setLocalQuestions([
      ...localQuestions,
      {
        text: "",
        input_type: type as Question['input_type'],
        order: nextOrder,
        weight: 1.0,
        is_required: true,
        min_value: (type === 'rating' || type === 'number') ? 1 : undefined,
        max_value: type === 'rating' ? 5 : (type === 'number' ? 100 : undefined),
        tempId: `temp-${crypto.randomUUID()}`,
      },
    ]);
  };

  const handleRemoveQuestion = (index: number) => {
    if (isBuilderLocked) return;
    const newQs = [...localQuestions];
    newQs.splice(index, 1);
    const reordered = newQs.map((q, idx) => ({ ...q, order: idx + 1 }));
    setLocalQuestions(reordered);
    toast({ title: "Question Removed", description: "Changes will be saved once you Save Draft." });
  };

  const handleQuestionChange = <K extends keyof Question>(index: number, field: K, value: Question[K]) => {
    const newQs = [...localQuestions];
    newQs[index] = { ...newQs[index], [field]: value };
    setLocalQuestions(newQs);
  };

  const handleSaveDraft = async () => {
    if (!selectedForm || isBuilderLocked) return;

    if (localQuestions.some((q) => !q.text || q.text.trim() === '')) {
      toast({ title: "Validation Error", description: "Question text cannot be empty.", variant: "destructive" });
      return;
    }

    if (completedAssignmentCount > 0 && hasQuestionChanges()) {
      dispatchModal({ type: "OPEN_SAVE_WARNING" });
      return;
    }

    await performSaveDraft();
  };

  const performSaveDraft = async () => {
    if (!selectedForm) return;
    const targetFormId = selectedForm.id;
    const saveRevision = draftRevisionRef.current;
    try {
      const synced = await draft.mutateAsync({
        formId: targetFormId,
        questions: buildSyncPayload(),
      });
      if (selectedFormIdRef.current === targetFormId) {
        if (draftRevisionRef.current === saveRevision) {
          setDraftQuestionsState({ formId: targetFormId, questions: synced.questions });
        }
      } else {
        draft.reset();
      }
      dispatchModal({ type: "CLOSE" });
      toast({ title: "Draft Saved", description: "All questions have been saved successfully." });
    } catch (e: unknown) {
      toast({ title: "Error Saving", description: formatApiError(e), variant: "destructive" });
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setLocalQuestions((items) => {
        const oldIndex = items.findIndex((i) => (i.id || i.tempId) === active.id);
        const newIndex = items.findIndex((i) => (i.id || i.tempId) === over.id);

        const reordered = arrayMove(items, oldIndex, newIndex);
        return reordered.map((q, idx) => ({ ...q, order: idx + 1 }));
      });
    }
  };

  const isSavingDraft = draft.isPending;
  const isActivating = isSavingDraft || activateFormMutation.isPending;

  if (formsLoading) {
    return <div className="p-12 flex justify-center"><IpesSpinner className="w-8 h-8" /></div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Form Builder</h1>
          <p className="text-muted-foreground">Create and manage evaluation forms</p>
        </div>
        <Dialog
          open={modal.kind === "create"}
          onOpenChange={(open) => {
            if (open) dispatchModal({ type: "OPEN_CREATE" });
            else if (!createFormMutation.isPending) dispatchModal({ type: "CLOSE" });
          }}
        >
          <DialogTrigger asChild>
            <Button className="gradient-hero text-primary-foreground">
              <Plus className="w-4 h-4 mr-2" />
              Create Form
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Create New Form</DialogTitle>
              <DialogDescription className="sr-only">
                Fill in the details below to create a new evaluation form.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Form Title</Label>
                <Input
                  placeholder="e.g., Mid-Year Peer Evaluation"
                  value={modal.kind === "create" ? modal.title : ""}
                  onChange={(e) => dispatchModal({ type: "SET_CREATE_FIELD", field: "title", value: e.target.value })}
                  maxLength={255}
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  placeholder="Brief description of this evaluation form..."
                  value={modal.kind === "create" ? modal.description : ""}
                  onChange={(e) => dispatchModal({ type: "SET_CREATE_FIELD", field: "description", value: e.target.value })}
                />
              </div>

              <Button className="w-full" onClick={handleCreateForm} disabled={createFormMutation.isPending}>
                {createFormMutation.isPending ? <IpesSpinner inline success={createFormMutation.success} className="w-4 h-4" /> : null}
                Create Form
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="forms">All Forms</TabsTrigger>
          <TabsTrigger value="builder" disabled={!selectedForm} className="max-w-[250px] sm:max-w-[350px]">
            Form Editor {selectedForm && <span className="truncate ml-1 align-bottom inline-block max-w-[120px] sm:max-w-[200px]">({selectedForm.title})</span>}
          </TabsTrigger>
          <TabsTrigger value="assignments" disabled={!selectedForm}>
            Assignments {selectedForm && formRules.length > 0 && `(${formRules.length} rule${formRules.length !== 1 ? 's' : ''})`}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="forms" className="space-y-4 pt-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search forms..."
              className="pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredForms.map((form) => (
              <Card
                key={form.id}
                className="hover:shadow-md transition-shadow cursor-pointer select-none"
                onDoubleClick={() => selectForm(form, "builder")}
                title="Double-click to open in Form Editor"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <FileEdit className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base truncate max-w-[180px]" title={form.title}>{form.title}</CardTitle>
                      </div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => selectForm(form, "builder")}>
                          <Edit className="w-4 h-4 mr-2" />
                          Edit Form
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => dispatchModal({ type: "OPEN_DUPLICATE", form })}>
                          <Copy className="w-4 h-4 mr-2" />
                          Duplicate
                        </DropdownMenuItem>
                        {form.status === "Active" && (
                          <DropdownMenuItem
                            onClick={() => dispatchModal({ type: "OPEN_RELEASE", form })}
                            className="text-purple-600 focus:bg-purple-50 focus:text-purple-700"
                            disabled={!form.questions || form.questions.length === 0}
                            title={(!form.questions || form.questions.length === 0) ? "Cannot release results for an empty form" : ""}
                          >
                            <Send className="w-4 h-4 mr-2" />
                            Release Results
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => dispatchModal({ type: "OPEN_DELETE", form })}
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-sm">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(form.status)}`}>
                      {getStatusText(form.status)}
                    </span>
                    <span className="text-muted-foreground text-xs">ID: #{form.id}</span>
                  </div>
                  <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                    <span>Created: {new Date(form.created_at).toLocaleDateString()}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
            {filteredForms.length === 0 && (
              <div className="col-span-full py-12 text-center text-muted-foreground">
                No forms found. Create your first form to get started.
              </div>
            )}
          </div>

          {/* ── Delete Confirmation Dialog ── */}
          <AlertDialog
            open={modal.kind === "delete"}
            onOpenChange={(open) => !open && !deleteFormMutation.isPending && dispatchModal({ type: "CLOSE" })}
          >
            <AlertDialogContent className="max-w-md">
              <AlertDialogHeader>
                <AlertDialogTitle className="break-words whitespace-normal overflow-hidden line-clamp-3 leading-tight">
                  Delete "{modal.kind === "delete" ? modal.form.title : ""}"?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This action is <strong>permanent and cannot be undone</strong>. The form, all its questions,
                  and any generated assignments will be deleted.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="mt-6 gap-2">
                <AlertDialogCancel disabled={deleteFormMutation.isPending}>Cancel</AlertDialogCancel>
                <Button
                  variant="destructive"
                  onClick={handleDeleteForm}
                  disabled={deleteFormMutation.isPending}
                >
                  {deleteFormMutation.isPending ? <IpesSpinner inline success={deleteFormMutation.success} className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                  Yes, Delete
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* ── Duplicate Confirmation Dialog ── */}
          <AlertDialog
            open={modal.kind === "duplicate"}
            onOpenChange={(open) => !open && !duplicateFormMutation.isPending && dispatchModal({ type: "CLOSE" })}
          >
            <AlertDialogContent className="max-w-md">
              <AlertDialogHeader>
                <AlertDialogTitle className="break-words whitespace-normal overflow-hidden line-clamp-3 leading-tight">
                  Duplicate "{modal.kind === "duplicate" ? modal.form.title : ""}"?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  A copy will be created as a draft with all questions included. Assignments and rules will not be copied.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="mt-6 gap-2">
                <AlertDialogCancel disabled={duplicateFormMutation.isPending}>Cancel</AlertDialogCancel>
                <Button
                  onClick={() => handleDuplicateForm(false)}
                  disabled={duplicateFormMutation.isPending}
                >
                  {duplicateFormMutation.isPending ? <IpesSpinner inline success={duplicateFormMutation.success} className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  Duplicate
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* ── Release Results Confirmation Dialog ── */}
          <AlertDialog
            open={modal.kind === "release"}
            onOpenChange={(open) => !open && !releaseResultsMutation.isPending && dispatchModal({ type: "CLOSE" })}
          >
            <AlertDialogContent className="max-w-md min-w-0">
              <AlertDialogHeader>
                <AlertDialogTitle className="break-words whitespace-normal overflow-hidden line-clamp-3 leading-tight">
                  Release Results for "{modal.kind === "release" ? modal.form.title : ""}"?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This will make the evaluation scores visible to all evaluatees.
                  The form will be deactivated for further responses.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="mt-6 gap-2">
                <AlertDialogCancel disabled={releaseResultsMutation.isPending}>Cancel</AlertDialogCancel>
                <Button
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                  onClick={handleReleaseResults}
                  disabled={releaseResultsMutation.isPending}
                >
                  {releaseResultsMutation.isPending ? <IpesSpinner inline success={releaseResultsMutation.success} className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                  Yes, Release Results
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

        </TabsContent>

        <TabsContent value="builder" className="space-y-4 pt-4">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Question Types Panel */}
            <Card className="lg:col-span-1 h-fit sticky top-4">
              <CardHeader>
                <CardTitle className="text-base">Add Question Types</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {isFormActive && (
                  <div className="bg-amber-50 text-amber-800 text-xs p-2.5 rounded border border-amber-200 mb-3">
                    Form is active. Deactivate to edit questions.
                  </div>
                )}
                {isFormReleased && (
                  <div className="bg-purple-50 text-purple-800 text-xs p-2.5 rounded border border-purple-200 mb-3">
                    Results have been released. This form is read-only.
                  </div>
                )}
                {questionTypes.map((type) => (
                  <div
                    key={type.id}
                    onClick={() => !isBuilderLocked && handleAddQuestion(type.id)}
                    className={`flex items-center gap-3 p-3 rounded-lg border border-border transition-colors ${
                      isBuilderLocked
                        ? "opacity-50 cursor-not-allowed"
                        : "hover:bg-muted cursor-pointer"
                    }`}
                  >
                    <type.icon className="w-5 h-5 text-primary" />
                    <div>
                      <p className="text-sm font-medium">{type.name}</p>
                      <p className="text-xs text-muted-foreground">{type.description}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Form Editor */}
            <div className="lg:col-span-3 space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                    <div className="flex-1 min-w-0 w-full pr-4">
                      <div className="flex items-center flex-wrap gap-2 mb-2">
                        <CardTitle className="leading-tight break-words whitespace-normal line-clamp-5 text-balance max-w-full">
                          {selectedForm?.title}
                        </CardTitle>
                        {isFormActive && <Badge className="bg-green-100 text-green-700 hover:bg-green-100 whitespace-nowrap">Published</Badge>}
                        {isFormReleased && <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100 whitespace-nowrap">Results Released</Badge>}
                      </div>
                      {selectedForm?.description && (
                        <p className="text-sm text-muted-foreground mt-1 truncate">{selectedForm.description}</p>
                      )}
                      {isFormDraft && hasQuestionChanges() && (
                        <div className="flex items-center gap-2 mt-3 text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-md text-xs w-fit animate-in fade-in slide-in-from-top-1">
                          <Info className="w-3.5 h-3.5 text-amber-500" />
                          <span className="font-medium">You have unsaved changes in this form.</span>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {isFormDraft && (
                        <Button variant="outline" size="sm" onClick={handleOpenEditDetails}>
                          <Edit className="w-4 h-4 mr-2" />
                          Edit Details
                        </Button>
                      )}
                      <Button variant="outline" onClick={handleSaveDraft} disabled={isBuilderLocked || isSavingDraft}>
                        {isSavingDraft || draft.success ? <IpesSpinner inline success={draft.success} className="w-4 h-4" /> : <Save className="w-4 h-4 mr-2" />}
                        {draft.success ? "Saved" : isSavingDraft ? "Saving..." : "Save Draft"}
                      </Button>

                      {/* Warning dialog for forms with completed responses */}
                      <AlertDialog
                        open={modal.kind === "saveWarning"}
                        onOpenChange={(open) => !open && !isSavingDraft && dispatchModal({ type: "CLOSE" })}
                      >
                        <AlertDialogContent className="max-w-md">
                          <AlertDialogHeader>
                            <AlertDialogTitle className="text-amber-600">Warning: Responses Will Be Affected</AlertDialogTitle>
                            <AlertDialogDescription className="space-y-2 pt-2">
                              <p>
                                This form has <strong>{completedAssignmentCount}</strong> completed evaluation{completedAssignmentCount !== 1 ? 's' : ''}.
                                Saving these changes will reset their status from "Completed" to "In Progress".
                              </p>
                              <p className="text-sm">
                                Members who already submitted will need to review and resubmit their responses. Existing answers will be preserved where questions remain unchanged.
                              </p>
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter className="mt-6 gap-2">
                            <AlertDialogCancel disabled={isSavingDraft}>Cancel</AlertDialogCancel>
                            <Button
                              variant="destructive"
                              onClick={performSaveDraft}
                              disabled={isSavingDraft}
                            >
                              {isSavingDraft ? <IpesSpinner inline success={draft.success} className="w-4 h-4" /> : null}
                              Save Anyway
                            </Button>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>

                      {isFormDraft && (
                        <>
                          <Button
                            className="gradient-hero text-primary-foreground focus:ring-2 focus:ring-primary focus:outline-none"
                            onClick={() => dispatchModal({ type: "OPEN_ACTIVATE_CONFIRM" })}
                            disabled={localQuestions.length === 0 || isActivating}
                            title={localQuestions.length === 0 ? "Add at least one question before activating this form" : ""}
                          >
                            <Send className="w-4 h-4 mr-2" />
                            Activate Form
                          </Button>
                          <AlertDialog
                            open={modal.kind === "activateConfirm"}
                            onOpenChange={(open) => !open && !isActivating && dispatchModal({ type: "CLOSE" })}
                          >
                            <AlertDialogContent className="max-w-md">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="break-words whitespace-normal overflow-hidden line-clamp-3 leading-tight">
                                  Activate "{selectedForm?.title}"?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  Activating changes the form state to 'Active' to allow responses.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter className="mt-6 gap-2">
                                <AlertDialogCancel disabled={isActivating}>Cancel</AlertDialogCancel>
                                <Button
                                  className="gradient-hero text-primary-foreground"
                                  onClick={handleActivateForm}
                                  disabled={isActivating}
                                >
                                  {isActivating ? <IpesSpinner inline success={activateFormMutation.success} className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                                  Yes, Activate
                                </Button>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>

                          {/* Warning dialog for activate with completed responses */}
                          <AlertDialog
                            open={modal.kind === "activateWarning"}
                            onOpenChange={(open) => !open && !isActivating && dispatchModal({ type: "CLOSE" })}
                          >
                            <AlertDialogContent className="max-w-md">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-amber-600">Warning: Responses Will Be Affected</AlertDialogTitle>
                                <AlertDialogDescription className="space-y-2 pt-2">
                                  <p>
                                    This form has <strong>{completedAssignmentCount}</strong> completed evaluation{completedAssignmentCount !== 1 ? 's' : ''}.
                                    Saving these changes will reset their status from "Completed" to "In Progress".
                                  </p>
                                  <p className="text-sm">
                                    Members who already submitted will need to review and resubmit their responses. Existing answers will be preserved where questions remain unchanged.
                                  </p>
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter className="mt-6 gap-2">
                                <AlertDialogCancel disabled={isActivating}>Cancel</AlertDialogCancel>
                                <Button
                                  variant="destructive"
                                  onClick={performActivateForm}
                                  disabled={isActivating}
                                >
                                  {isActivating ? <IpesSpinner inline success={activateFormMutation.success} className="w-4 h-4" /> : null}
                                  Save & Activate
                                </Button>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </>
                      )}

                      {isFormActive && (
                        <>
                          <Button
                            variant="outline"
                            className="text-amber-700 font-semibold border-amber-500 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-600 transition-all duration-200 shadow-sm"
                            onClick={() => dispatchModal({ type: "OPEN_DEACTIVATE" })}
                          >
                            <Archive className="w-4 h-4 mr-2" />
                            Deactivate Form
                          </Button>
                          <AlertDialog
                            open={modal.kind === "deactivate"}
                            onOpenChange={(open) => !open && !deactivateFormMutation.isPending && dispatchModal({ type: "CLOSE" })}
                          >
                            <AlertDialogContent className="max-w-md">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="break-words whitespace-normal overflow-hidden line-clamp-3 leading-tight">
                                  Deactivate "{selectedForm?.title}"?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will close the form to new evaluations, preventing any assignments from being completed.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter className="mt-6 gap-2">
                                <AlertDialogCancel disabled={deactivateFormMutation.isPending}>Cancel</AlertDialogCancel>
                                <Button
                                  variant="destructive"
                                  onClick={handleDeactivateForm}
                                  disabled={deactivateFormMutation.isPending}
                                >
                                  {deactivateFormMutation.isPending ? <IpesSpinner inline success={deactivateFormMutation.success} className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                                  Yes, Deactivate
                                </Button>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Inline Edit Details Panel */}
                  {isEditingDetails && isFormDraft && (
                    <div className="mt-4 p-4 rounded-lg border border-border bg-muted/30 space-y-4">
                      <p className="text-sm font-semibold">Edit Form Details</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-xs">Title</Label>
                          <Input
                            value={editFormData.title}
                            onChange={(e) => setEditFormData(d => ({ ...d, title: e.target.value }))}
                            placeholder="Form title"
                            maxLength={255}
                          />
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-xs">Description</Label>
                          <Textarea
                            value={editFormData.description}
                            onChange={(e) => setEditFormData(d => ({ ...d, description: e.target.value }))}
                            placeholder="Brief description (optional)"
                            rows={2}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Start Date</Label>
                          <Input
                            type="date"
                            value={editFormData.start_date}
                            onChange={(e) => setEditFormData(d => ({ ...d, start_date: e.target.value }))}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">End Date</Label>
                          <Input
                            type="date"
                            value={editFormData.end_date}
                            onChange={(e) => setEditFormData(d => ({ ...d, end_date: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <Button variant="outline" size="sm" onClick={() => setIsEditingDetails(false)}>Cancel</Button>
                        <Button size="sm" onClick={handleSaveDetails} disabled={updateFormMutation.isPending}>
                          {updateFormMutation.isPending ? <IpesSpinner inline success={updateFormMutation.success} className="w-4 h-4" /> : <Save className="w-4 h-4 mr-2" />}
                          Save Changes
                        </Button>
                      </div>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {questionsLoading ? (
                    <div className="p-8 text-center text-muted-foreground animate-pulse">Loading questions...</div>
                  ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEnd}
                    >
                      <SortableContext
                        items={localQuestions.map((q, idx) => q.id || q.tempId || `idx-${idx}`)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-4">
                          {localQuestions.map((question, idx) => (
                            <SortableQuestionItem
                              key={question.id || question.tempId || `idx-${idx}`}
                              question={question}
                              idx={idx}
                              isLocked={isBuilderLocked}
                              handleQuestionChange={handleQuestionChange}
                              handleRemoveQuestion={handleRemoveQuestion}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  )}

                  {localQuestions.length === 0 && !questionsLoading && (
                    <div className="py-12 text-center border-2 border-dashed border-border rounded-lg text-muted-foreground">
                      No questions yet. Click a question type on the left to add one.
                    </div>
                  )}

                  {isFormDraft && (
                    <div className="bg-blue-50/50 text-blue-800 text-sm p-3 rounded border border-blue-100 flex items-start gap-2">
                      <Info className="w-4 h-4 mt-0.5 text-blue-500 shrink-0" />
                      <p>Remember to click <strong>Save Draft</strong> after making changes to questions.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* ── Assignments Tab ── */}
        <TabsContent value="assignments" className="space-y-6 pt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Assignment Rules for: {selectedForm?.title}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Define who evaluates whom. Each rule cross-matches all matching evaluators with all matching evaluatees.
                Leave a field blank to match <em>any</em> unit or position.
              </p>
            </CardHeader>
            <CardContent className="space-y-6">
              {isFormReleased && (
                <div className="bg-purple-50 text-purple-800 text-xs p-3 rounded border border-purple-200">
                  Results have been released. Assignment rules are locked.
                </div>
              )}

              {/* Rule Builder */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 bg-muted/30 rounded-lg border border-border">
                {/* Evaluator Side */}
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Evaluator (Who evaluates)</p>
                  <div className="space-y-2">
                    <Label className="text-xs">Organization Unit</Label>
                    <Select
                      value={newRule.evaluator_unit?.toString() ?? "__any_unit__"}
                      onValueChange={(v) => setNewRule(r => ({ ...r, evaluator_unit: v === '__any_unit__' ? null : parseInt(v, 10) }))}
                      disabled={isFormReleased}
                    >
                      <SelectTrigger><SelectValue placeholder="Any unit" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__any_unit__">Any unit</SelectItem>
                        {(units as OrganizationUnit[]).map(u => <SelectItem key={u.id} value={u.id.toString()}>{u.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">Position</Label>
                    <Select
                      value={newRule.evaluator_position?.toString() ?? "__any_pos__"}
                      onValueChange={(v) => setNewRule(r => ({ ...r, evaluator_position: v === '__any_pos__' ? null : parseInt(v, 10) }))}
                      disabled={isFormReleased}
                    >
                      <SelectTrigger><SelectValue placeholder="Any position" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__any_pos__">Any position</SelectItem>
                        {(positions as PositionType[]).map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Evaluatee Side */}
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Evaluatee (Who gets evaluated)</p>
                  <div className="space-y-2">
                    <Label className="text-xs">Organization Unit</Label>
                    <Select
                      value={newRule.evaluatee_unit?.toString() ?? "__any_unit__"}
                      onValueChange={(v) => setNewRule(r => ({ ...r, evaluatee_unit: v === '__any_unit__' ? null : parseInt(v, 10) }))}
                      disabled={isFormReleased}
                    >
                      <SelectTrigger><SelectValue placeholder="Any unit" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__any_unit__">Any unit</SelectItem>
                        {(units as OrganizationUnit[]).map(u => <SelectItem key={u.id} value={u.id.toString()}>{u.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">Position</Label>
                    <Select
                      value={newRule.evaluatee_position?.toString() ?? "__any_pos__"}
                      onValueChange={(v) => setNewRule(r => ({ ...r, evaluatee_position: v === '__any_pos__' ? null : parseInt(v, 10) }))}
                      disabled={isFormReleased}
                    >
                      <SelectTrigger><SelectValue placeholder="Any position" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__any_pos__">Any position</SelectItem>
                        {(positions as PositionType[]).map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Exclude Self + Add Button */}
                <div className="md:col-span-2 flex items-center justify-between pt-2">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRule.exclude_self}
                      onChange={(e) => setNewRule(r => ({ ...r, exclude_self: e.target.checked }))}
                      disabled={isFormReleased}
                      className="rounded border-gray-300 text-primary"
                    />
                    Exclude self-evaluation (evaluator ≠ evaluatee)
                  </label>
                  <Button onClick={handleAddRule} disabled={createRuleMutation.isPending || isFormReleased}>
                    {createRuleMutation.isPending || createRuleMutation.success ? <IpesSpinner inline success={createRuleMutation.success} className="w-4 h-4" /> : <Plus className="w-4 h-4 mr-2" />}
                    Add Rule
                  </Button>
                </div>
              </div>

              {/* Saved Rules List */}
              <div className="space-y-2">
                <p className="text-sm font-medium">Saved Rules {formRules.length > 0 && <span className="text-muted-foreground">({formRules.length})</span>}</p>
                {rulesLoading && <div className="text-muted-foreground text-sm animate-pulse">Loading rules...</div>}
                {!rulesLoading && formRules.length === 0 && (
                  <div className="py-6 text-center border-2 border-dashed border-border rounded-lg text-muted-foreground text-sm">
                    No rules yet. Add one above to define who evaluates whom.
                  </div>
                )}
                {formRules.map((rule) => (
                  <div key={rule.id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-primary" />
                      <p className="text-sm font-mono">{ruleLabel(rule)}</p>
                      {rule.exclude_self && <Badge variant="outline" className="text-xs">No self-eval</Badge>}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive h-8 w-8"
                      onClick={() => handleDeleteRule(rule)}
                      disabled={deletingRuleIds.has(rule.id) || isFormReleased}
                    >
                      {deletingRuleIds.has(rule.id)
                        ? <IpesSpinner inline className="w-4 h-4" />
                        : <Trash2 className="w-4 h-4" />}
                    </Button>
                  </div>
                ))}
              </div>

              {/* Generate Button */}
              {(formRules.length > 0 || rulesLoading) && (
                <div className="pt-2 border-t border-border flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {rulesLoading
                      ? "Loading rules…"
                      : `Applies ${formRules.length} rule(s) to generate concrete person-to-person assignments. Existing assignments are never duplicated.`}
                  </p>
                  <Button
                    className="gradient-hero text-primary-foreground"
                    onClick={handleGenerateAssignments}
                    disabled={
                      generateMutation.isPending ||
                      rulesLoading ||
                      !isFormActive ||
                      serverQuestionCount === 0
                    }
                    title={
                      !isFormActive
                        ? "Activate the form before generating assignments"
                        : serverQuestionCount === 0
                          ? "Form must have questions before assignments can be generated"
                          : ""
                    }
                  >
                    {generateMutation.isPending || generateMutation.success ? <IpesSpinner inline success={generateMutation.success} className="w-4 h-4" /> : <Send className="w-4 h-4 mr-2" />}
                    Generate Assignments
                  </Button>
                </div>
              )}

            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
    </div>
  );
};

export default AdminFormBuilder;
