import { createElement } from '@lwc/engine-dom';
import { registerApexTestWireAdapter } from '@salesforce/wire-service-jest-util';
import TodoPendingList from 'c/todoPendingList';
import getPendingTasks from '@salesforce/apex/TaskController.getPendingTasks';
import createTask from '@salesforce/apex/TaskController.createTask';
import deleteTask from '@salesforce/apex/TaskController.deleteTask';

const getPendingTasksAdapter = registerApexTestWireAdapter(getPendingTasks);

const MOCK_TASKS = [
    { Id: 'a001', Name: 'Buy groceries', Due_Date__c: null },
    { Id: 'a002', Name: 'Walk the dog', Due_Date__c: '2026-03-15' }
];

function flushPromises() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('c-todo-pending-list', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('renders task items when wire adapter returns data', async () => {
        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const taskItems = element.shadowRoot.querySelectorAll('.task-item');
        expect(taskItems).toHaveLength(2);
    });

    it('shows the due date when a task has Due_Date__c', async () => {
        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const dueDates = element.shadowRoot.querySelectorAll('.task-due-date');
        expect(dueDates).toHaveLength(1);
    });

    it('shows empty state when wire returns an empty array', async () => {
        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: [], error: undefined });
        await flushPromises();

        const emptyState = element.shadowRoot.querySelector('.empty-state');
        expect(emptyState).not.toBeNull();
    });

    it('does not show empty state when tasks exist', async () => {
        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const emptyState = element.shadowRoot.querySelector('.empty-state');
        expect(emptyState).toBeNull();
    });

    it('does not call createTask when input is empty', async () => {
        createTask.mockResolvedValue(undefined);

        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: [], error: undefined });
        await flushPromises();

        const button = element.shadowRoot.querySelector('lightning-button');
        button.click();
        await flushPromises();

        expect(createTask).not.toHaveBeenCalled();
    });

    it('calls createTask with the entered task name', async () => {
        createTask.mockResolvedValue(undefined);

        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: [], error: undefined });
        await flushPromises();

        const input = element.shadowRoot.querySelector('lightning-input[label="New Task"]');
        input.value = 'New Task Name';
        input.dispatchEvent(new CustomEvent('change', { detail: { value: 'New Task Name' } }));

        const button = element.shadowRoot.querySelector('lightning-button');
        button.click();
        await flushPromises();

        expect(createTask).toHaveBeenCalledWith({ taskName: 'New Task Name' });
    });

    it('dispatches ShowToastEvent on createTask error', async () => {
        createTask.mockRejectedValue({ body: { message: 'Insert failed' } });

        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: [], error: undefined });
        await flushPromises();

        const toastHandler = jest.fn();
        element.addEventListener('lightning__showtoast', toastHandler);

        const input = element.shadowRoot.querySelector('lightning-input[label="New Task"]');
        input.value = 'Fail Task';
        input.dispatchEvent(new CustomEvent('change', { detail: { value: 'Fail Task' } }));

        const button = element.shadowRoot.querySelector('lightning-button');
        button.click();
        await flushPromises();

        expect(toastHandler).toHaveBeenCalled();
    });

    it('calls deleteTask when delete is confirmed', async () => {
        deleteTask.mockResolvedValue(undefined);

        const element = createElement('c-todo-pending-list', { is: TodoPendingList });
        document.body.appendChild(element);

        getPendingTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const deleteBtn = element.shadowRoot.querySelector('lightning-button-icon[alternative-text="Delete Task"]');
        deleteBtn.click();
        await flushPromises();

        expect(deleteTask).toHaveBeenCalledWith({ taskId: 'a001' });
    });
});
