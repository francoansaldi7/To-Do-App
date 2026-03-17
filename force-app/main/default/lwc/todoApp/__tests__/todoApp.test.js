import { createElement } from '@lwc/engine-dom';
import TodoApp from 'c/todoApp';

describe('c-todo-app', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('renders both child list components', () => {
        const element = createElement('c-todo-app', { is: TodoApp });
        document.body.appendChild(element);

        expect(element.shadowRoot.querySelector('c-todo-pending-list')).not.toBeNull();
        expect(element.shadowRoot.querySelector('c-todo-completed-list')).not.toBeNull();
    });

    it('renders a two-column layout', () => {
        const element = createElement('c-todo-app', { is: TodoApp });
        document.body.appendChild(element);

        const columns = element.shadowRoot.querySelectorAll('.column');
        expect(columns).toHaveLength(2);
    });

    it('calls refreshData on both children when refreshlists fires from pending list', () => {
        const element = createElement('c-todo-app', { is: TodoApp });
        document.body.appendChild(element);

        const pendingList = element.shadowRoot.querySelector('c-todo-pending-list');
        const completedList = element.shadowRoot.querySelector('c-todo-completed-list');

        pendingList.refreshData = jest.fn();
        completedList.refreshData = jest.fn();

        pendingList.dispatchEvent(new CustomEvent('refreshlists', { bubbles: true, composed: true }));

        expect(pendingList.refreshData).toHaveBeenCalledTimes(1);
        expect(completedList.refreshData).toHaveBeenCalledTimes(1);
    });

    it('calls refreshData on both children when refreshlists fires from completed list', () => {
        const element = createElement('c-todo-app', { is: TodoApp });
        document.body.appendChild(element);

        const pendingList = element.shadowRoot.querySelector('c-todo-pending-list');
        const completedList = element.shadowRoot.querySelector('c-todo-completed-list');

        pendingList.refreshData = jest.fn();
        completedList.refreshData = jest.fn();

        completedList.dispatchEvent(new CustomEvent('refreshlists', { bubbles: true, composed: true }));

        expect(pendingList.refreshData).toHaveBeenCalledTimes(1);
        expect(completedList.refreshData).toHaveBeenCalledTimes(1);
    });
});
