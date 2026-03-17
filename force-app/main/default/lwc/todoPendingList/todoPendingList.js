// ─── Imports ──────────────────────────────────────────────────────────────────
// LWC core decorators:
//   @track  → makes arrays/objects deeply reactive (UI updates when items change)
//   @wire   → automatically calls an Apex method and updates the component when data arrives
//   @api    → marks a property or method as public so parent components can use it
import { LightningElement, track, wire, api } from 'lwc';

// Apex methods from TaskController — each one talks to the Salesforce database
import getPendingTasks from '@salesforce/apex/TaskController.getPendingTasks';
import createTask from '@salesforce/apex/TaskController.createTask';
import deleteTask from '@salesforce/apex/TaskController.deleteTask';
import updateTaskName from '@salesforce/apex/TaskController.updateTaskName';
import toggleTaskStatus from '@salesforce/apex/TaskController.toggleTaskStatus';

// refreshApex re-runs a @wire query to get the latest data from Salesforce
import { refreshApex } from '@salesforce/apex';

// Opens a built-in Salesforce confirmation dialog ("Are you sure?")
import LightningConfirm from 'lightning/confirm';

// Shows a small pop-up notification (toast) at the top of the screen
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// Lets us navigate to a Salesforce record page when the user clicks a task name
import { NavigationMixin } from 'lightning/navigation';

// ─── Component ────────────────────────────────────────────────────────────────
export default class TodoPendingList extends NavigationMixin(LightningElement) {

    @track tasks;          // list of pending task records shown in the UI
    newTaskName = '';      // text the user types in the "New Task" input
    wiredResult;           // stored wire result so we can call refreshApex later

    editingTaskId = null;  // ID of the task currently being edited inline (null = none)
    draftValue = '';       // temporary text while the user edits a task name
    isLoading = true;      // shows a spinner until the first data load finishes

    // Returns true when there is at least one task to display
    get hasTasks() {
        return this.tasks && this.tasks.length > 0;
    }

    // Returns true when loading is done AND there are no tasks — shows the empty state message
    get showEmptyState() {
        return !this.isLoading && (!this.tasks || this.tasks.length === 0);
    }

    // Public method — the parent (todoApp) can call this to force a data reload.
    // The @api decorator makes it accessible from outside this component.
    @api
    refreshData() {
        return refreshApex(this.wiredResult);
    }

    // @wire automatically calls getPendingTasks when the component loads.
    // Every time the result changes (data or error), this function runs again.
    @wire(getPendingTasks)
    wiredTasks(result) {
        this.wiredResult = result; // save a reference for refreshApex to use later
        this.isLoading = false;    // hide the spinner once we have a response

        if (result.data) {
            // Add an 'isEditing' flag to each task so the template knows
            // whether to show the normal name or the inline edit input
            this.tasks = result.data.map(task => ({
                ...task,       // copy all existing task fields
                isEditing: false
            }));
        } else if (result.error) {
            this.showToast('Error', 'Failed to load tasks', 'error');
        }
    }

    // Updates newTaskName as the user types in the input field
    handleInputChange(event) {
        this.newTaskName = event.target.value;
    }

    // Called when the user clicks "Add Task" — creates the task in Salesforce
    handleAddTask() {
        // Don't do anything if the input is empty or just spaces
        if (!this.newTaskName || this.newTaskName.trim() === '') {
            return;
        }

        createTask({ taskName: this.newTaskName })
            .then(() => {
                this.newTaskName = ''; // clear the input after a successful save
                this.showToast('Success', 'Task created', 'success');
                return refreshApex(this.wiredResult); // reload the list
            })
            .catch(error => {
                this.showToast('Error', error?.body?.message || 'Failed to create task', 'error');
            });
    }

    // Called when the user ticks the checkbox next to a task —
    // flips the task between Pending and Completed
    handleCheckboxChange(event) {
        const taskId = event.currentTarget.dataset.id; // read the task ID from data-id attribute

        toggleTaskStatus({ taskId })
            .then(() => {
                // Tell the parent component to also refresh the completed list
                this.dispatchEvent(new CustomEvent('refreshlists'));
                return refreshApex(this.wiredResult);
            })
            .catch(error => {
                this.showToast('Error', error?.body?.message || 'Failed to update task', 'error');
            });
    }

    // Called when the user clicks the delete (×) button.
    // async/await lets us wait for the confirmation dialog before doing anything.
    async handleDeleteTask(event) {
        const taskId = event.currentTarget.dataset.id;

        // Show a confirmation popup — result is true if the user clicked OK
        const result = await LightningConfirm.open({
            message: '¿Desea borrar esta tarea?',
            variant: 'header',
            label: 'Confirmación'
        });

        if (result) {
            try {
                await deleteTask({ taskId });
                this.showToast('Success', 'Task deleted', 'success');
                await refreshApex(this.wiredResult);
            } catch (error) {
                this.showToast('Error', error?.body?.message || 'Failed to delete task', 'error');
            }
        }
    }

    // Lets the user press Enter instead of clicking the "Add Task" button
    handleAddKeyDown(event) {
        if (event.key === 'Enter') {
            event.preventDefault(); // stop the browser's default Enter behaviour
            this.handleAddTask();
        }
    }

    // Navigates to the Salesforce record page for the clicked task
    handleNavigateToRecord(event) {
        const recordId = event.currentTarget.dataset.id;

        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId: recordId,
                objectApiName: 'To_Do_Task__c',
                actionName: 'view'
            }
        });
    }

    /* ===========================
    INLINE EDITING
    =========================== */

    // Called when the user clicks the pencil (edit) icon next to a task.
    // Sets that task into edit mode and pre-fills the input with the current name.
    handleEditTask(event) {
        const taskId = event.currentTarget.dataset.id;

        // Use map() to rebuild the array with only the clicked task set to isEditing = true
        this.tasks = this.tasks.map(task => ({
            ...task,
            isEditing: task.Id === taskId
        }));

        this.editingTaskId = taskId;
        this.draftValue = this.tasks.find(t => t.Id === taskId).Name; // pre-fill input
    }

    // Keeps draftValue in sync as the user types inside the inline edit input
    handleInputEditChange(event) {
        this.draftValue = event.target.value;
    }

    // Keyboard shortcuts while the inline edit input is focused:
    //   Enter → save   |   Escape → cancel
    handleEditKeyDown(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            this.saveInlineEdit();
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            this.handleCancelEdit();
        }
    }

    // Saves the edited task name when the user presses Enter (keyboard shortcut path)
    async saveInlineEdit() {
        if (!this.draftValue || !this.draftValue.trim()) {
            return; // don't save if the field is blank
        }

        try {
            await updateTaskName({
                taskId: this.editingTaskId,
                newName: this.draftValue
            });

            this.editingTaskId = null;

            // Turn off edit mode for all tasks
            this.tasks = this.tasks.map(task => ({
                ...task,
                isEditing: false
            }));

            this.showToast('Success', 'Task updated', 'success');
            await refreshApex(this.wiredResult);

        } catch (error) {
            this.showToast('Error', error?.body?.message || 'Failed to update task', 'error');
        }
    }

    // Saves the edited task name when the user clicks the ✓ icon (button click path)
    async handleSaveTask(event) {
        const taskId = event.currentTarget.dataset.id;

        if (!this.draftValue || !this.draftValue.trim()) {
            return;
        }

        try {
            await updateTaskName({
                taskId,
                newName: this.draftValue
            });

            this.editingTaskId = null;
            this.showToast('Success', 'Task updated', 'success');
            await refreshApex(this.wiredResult);

        } catch (error) {
            this.showToast('Error', error?.body?.message || 'Failed to update task', 'error');
        }
    }

    // Discards any changes and exits edit mode without saving
    handleCancelEdit() {
        this.editingTaskId = null;
        this.draftValue = '';

        this.tasks = this.tasks.map(task => ({
            ...task,
            isEditing: false
        }));
    }

    // Helper that fires a toast notification.
    // variant controls the colour: 'success' = green, 'error' = red, 'info' = blue
    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}