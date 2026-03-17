import { createElement } from 'lwc';
import { registerApexTestWireAdapter } from '@salesforce/wire-service-jest-util';
import TodoCompletedList from 'c/todoCompletedList';
import getCompletedTasks from '@salesforce/apex/TaskController.getCompletedTasks';
import deleteTask from '@salesforce/apex/TaskController.deleteTask';

const getCompletedTasksAdapter = registerApexTestWireAdapter(getCompletedTasks);

const MOCK_TASKS = [
    { Id: 'b001', Name: 'Finish report', Completed_Date__c: '2026-03-01' },
    { Id: 'b002', Name: 'Send email', Completed_Date__c: '2026-02-28' }
];

function flushPromises() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('c-todo-completed-list', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('renders task items when wire adapter returns data', async () => {
        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        getCompletedTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const taskItems = element.shadowRoot.querySelectorAll('.task-item');
        expect(taskItems).toHaveLength(2);
    });

    it('shows empty state when wire returns an empty array', async () => {
        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        getCompletedTasksAdapter.emit({ data: [], error: undefined });
        await flushPromises();

        const emptyState = element.shadowRoot.querySelector('.empty-state');
        expect(emptyState).not.toBeNull();
    });

    it('does not show empty state when tasks exist', async () => {
        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        getCompletedTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const emptyState = element.shadowRoot.querySelector('.empty-state');
        expect(emptyState).toBeNull();
    });

    it('renders All, This Week, and This Month filter options', () => {
        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        const combobox = element.shadowRoot.querySelector('lightning-combobox');
        expect(combobox.options).toHaveLength(3);
        expect(combobox.options[0].value).toBe('');
        expect(combobox.options[1].value).toBe('WEEK');
        expect(combobox.options[2].value).toBe('MONTH');
    });

    it('updates selectedFilter when filter combobox changes', async () => {
        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        const combobox = element.shadowRoot.querySelector('lightning-combobox');
        combobox.dispatchEvent(new CustomEvent('change', { detail: { value: 'WEEK' } }));
        await flushPromises();

        expect(combobox.value).toBe('WEEK');
    });

    it('dispatches refreshlists event when a task is unchecked', async () => {
        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        getCompletedTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const refreshHandler = jest.fn();
        element.addEventListener('refreshlists', refreshHandler);

        const checkbox = element.shadowRoot.querySelector('lightning-input[type="checkbox"]');
        checkbox.dispatchEvent(new CustomEvent('change'));
        await flushPromises();

        expect(refreshHandler).toHaveBeenCalled();
    });

    it('calls deleteTask when delete is confirmed', async () => {
        deleteTask.mockResolvedValue(undefined);

        const element = createElement('c-todo-completed-list', { is: TodoCompletedList });
        document.body.appendChild(element);

        getCompletedTasksAdapter.emit({ data: MOCK_TASKS, error: undefined });
        await flushPromises();

        const deleteBtn = element.shadowRoot.querySelector('lightning-button-icon[alternative-text="Delete Task"]');
        deleteBtn.click();
        await flushPromises();

        expect(deleteTask).toHaveBeenCalledWith({ taskId: 'b001' });
    });
});
