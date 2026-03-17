// ─── Imports ──────────────────────────────────────────────────────────────────
// LWC core decorators:
//   @track → makes arrays/objects deeply reactive (UI updates when items change)
//   @wire  → automatically calls an Apex method and updates the component when data arrives
//   @api   → marks a method as public so the parent component can call it
import { LightningElement, api, track, wire } from 'lwc';

// Apex methods from TaskController — each one talks to the Salesforce database
import getCompletedTasks from '@salesforce/apex/TaskController.getCompletedTasks';
import toggleTaskStatus from '@salesforce/apex/TaskController.toggleTaskStatus';
import deleteTask from '@salesforce/apex/TaskController.deleteTask';

// refreshApex re-runs a @wire query to get the latest data from Salesforce
import { refreshApex } from '@salesforce/apex';

// Opens a built-in Salesforce confirmation dialog ("Are you sure?")
import LightningConfirm from 'lightning/confirm';

// Shows a small pop-up notification (toast) at the top of the screen
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// Lets us navigate to a Salesforce record page when the user clicks a task name
import { NavigationMixin } from 'lightning/navigation';

// ─── Component ────────────────────────────────────────────────────────────────
export default class TodoCompletedList extends NavigationMixin(LightningElement) {

    @track tasks;          // list of completed task records shown in the UI
    selectedFilter = '';   // current filter value: '' = All, 'WEEK', or 'MONTH'
    wiredResult;           // stored wire result so we can call refreshApex later
    isLoading = true;      // shows a spinner until the first data load finishes

    // The options shown in the filter dropdown
    get filterOptions() {
        return [
            { label: 'All',        value: '' },
            { label: 'This Week',  value: 'WEEK' },
            { label: 'This Month', value: 'MONTH' }
        ];
    }

    // Returns true when there is at least one task to display
    get hasTasks() {
        return this.tasks && this.tasks.length > 0;
    }

    // Returns true when loading is done AND there are no tasks — shows the empty state message
    get showEmptyState() {
        return !this.isLoading && (!this.tasks || this.tasks.length === 0);
    }

    // @wire automatically calls getCompletedTasks when the component loads (or when
    // selectedFilter changes — the $ prefix means "watch this property for changes").
    @wire(getCompletedTasks, { filterType: '$selectedFilter' })
    wiredTasks(result) {
        this.wiredResult = result; // save a reference for refreshApex to use later
        this.isLoading = false;    // hide the spinner once we have a response

        if (result.data) {
            this.tasks = result.data;
        } else if (result.error) {
            this.showToast('Error', 'Failed to load completed tasks', 'error');
        }
    }

    // Called when the user picks a different option in the filter dropdown.
    // Updating selectedFilter automatically re-triggers the @wire above.
    handleFilterChange(event) {
        this.isLoading = true;                 // show spinner while reloading
        this.selectedFilter = event.detail.value;
    }

    // Called when the user un-ticks the checkbox next to a completed task —
    // moves it back to Pending
    handleCheckboxChange(event) {
        const taskId = event.currentTarget.dataset.id; // read the task ID from data-id attribute

        toggleTaskStatus({ taskId })
            .then(() => {
                // Tell the parent component to also refresh the pending list
                this.dispatchEvent(new CustomEvent('refreshlists'));
                return refreshApex(this.wiredResult);
            })
            .catch(error => {
                this.showToast('Error', error?.body?.message || 'Failed to update task', 'error');
            });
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

    // Public method — the parent (todoApp) can call this to force a data reload.
    // The @api decorator makes it accessible from outside this component.
    @api
    refreshData() {
        return refreshApex(this.wiredResult);
    }

    // Called when the user clicks the delete (×) button.
    // async/await lets us wait for the confirmation dialog before doing anything.
    async handleDeleteTask(event) {
        const taskId = event.currentTarget.dataset.id;

        // Show a confirmation popup — result is true if the user clicked OK
        const result = await LightningConfirm.open({
            message: 'Do you wish to delete this task?',
            variant: 'header',
            label: 'Confirm Delete'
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

    // Helper that fires a toast notification.
    // variant controls the colour: 'success' = green, 'error' = red, 'info' = blue
    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}