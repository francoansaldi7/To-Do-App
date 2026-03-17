// Unit tests for TaskController. Each method in the controller has at least one
// positive test and, where applicable, a negative / edge-case test.
@IsTest
private class TaskControllerTest {

    /**
     * Shared test data created once per test class run.
     * @TestSetup runs before every test method automatically.
     * Using LIMIT avoids governor issues if other tests also insert tasks.
     */
    @TestSetup
    static void setupTestData() {
        // Two pending + one completed task owned by the running (test) user
        List<To_Do_Task__c> tasks = new List<To_Do_Task__c>{
            new To_Do_Task__c(Name = 'Pending Task 1', Completed__c = false, Status__c = 'Pending'),
            new To_Do_Task__c(Name = 'Pending Task 2', Completed__c = false, Status__c = 'Pending'),
            new To_Do_Task__c(
                Name = 'Completed Task',
                Completed__c = true,
                Status__c = 'Completed',
                Completed_Date__c = Date.today() // today ensures it passes WEEK and MONTH filters
            )
        };
        insert tasks;
    }

    // ─── getPendingTasks ──────────────────────────────────────────────────────

    /** Verifies that only non-completed tasks owned by the current user are returned. */
    @IsTest
    static void testGetPendingTasks_returnsOnlyPendingForCurrentUser() {
        Test.startTest();
        List<To_Do_Task__c> result = TaskController.getPendingTasks();
        Test.stopTest();

        Assert.isNotNull(result);
        Assert.areEqual(2, result.size()); // exactly the 2 pending tasks from setup
        for (To_Do_Task__c t : result) {
            Assert.isFalse(t.Completed__c); // no completed tasks should slip through
        }
    }

    // ─── getCompletedTasks ────────────────────────────────────────────────────

    /** Empty string filter → "All" — should return the one completed task from setup. */
    @IsTest
    static void testGetCompletedTasks_allFilter_returnsAllCompleted() {
        Test.startTest();
        List<To_Do_Task__c> result = TaskController.getCompletedTasks('');
        Test.stopTest();

        Assert.areEqual(1, result.size());
        Assert.areEqual('Completed Task', result[0].Name);
    }

    /** WEEK filter — setup task was completed today, so it must be included. */
    @IsTest
    static void testGetCompletedTasks_weekFilter_includesTaskCompletedToday() {
        Test.startTest();
        List<To_Do_Task__c> result = TaskController.getCompletedTasks('WEEK');
        Test.stopTest();

        Assert.areEqual(1, result.size());
    }

    /** MONTH filter — same logic as WEEK; today's task must appear. */
    @IsTest
    static void testGetCompletedTasks_monthFilter_includesTaskCompletedToday() {
        Test.startTest();
        List<To_Do_Task__c> result = TaskController.getCompletedTasks('MONTH');
        Test.stopTest();

        Assert.areEqual(1, result.size());
    }

    /** Any unrecognised filter value falls through to the "all" else branch. */
    @IsTest
    static void testGetCompletedTasks_unknownFilter_returnsAll() {
        Test.startTest();
        List<To_Do_Task__c> result = TaskController.getCompletedTasks('UNKNOWN');
        Test.stopTest();

        Assert.areEqual(1, result.size());
    }

    /** Inserts a task completed 2 months ago and confirms the WEEK filter excludes it. */
    @IsTest
    static void testGetCompletedTasks_weekFilter_excludesOldTask() {
        To_Do_Task__c oldTask = new To_Do_Task__c(
            Name = 'Old Completed Task',
            Completed__c = true,
            Status__c = 'Completed',
            Completed_Date__c = Date.today().addMonths(-2) // outside WEEK and MONTH windows
        );
        insert oldTask;

        Test.startTest();
        List<To_Do_Task__c> result = TaskController.getCompletedTasks('WEEK');
        Test.stopTest();

        // Only the task from @TestSetup (completed today) should remain
        Assert.areEqual(1, result.size(), 'Only this week\'s task should be returned');
    }

    // ─── toggleTaskStatus ─────────────────────────────────────────────────────

    /** Ticking a pending task must flip Completed__c to true and set Status to Completed. */
    @IsTest
    static void testToggleTaskStatus_pendingToComplete() {
        To_Do_Task__c task = [SELECT Id FROM To_Do_Task__c WHERE Name = 'Pending Task 1' LIMIT 1];

        Test.startTest();
        TaskController.toggleTaskStatus(task.Id);
        Test.stopTest();

        To_Do_Task__c updated = [SELECT Completed__c, Status__c FROM To_Do_Task__c WHERE Id = :task.Id];
        Assert.isTrue(updated.Completed__c);
        Assert.areEqual('Completed', updated.Status__c);
    }

    /** Un-ticking a completed task must flip it back to Pending and clear Completed_Date__c. */
    @IsTest
    static void testToggleTaskStatus_completeToPending() {
        To_Do_Task__c task = [SELECT Id FROM To_Do_Task__c WHERE Name = 'Completed Task' LIMIT 1];

        Test.startTest();
        TaskController.toggleTaskStatus(task.Id);
        Test.stopTest();

        To_Do_Task__c updated = [SELECT Completed__c, Status__c, Completed_Date__c FROM To_Do_Task__c WHERE Id = :task.Id];
        Assert.isFalse(updated.Completed__c);
        Assert.areEqual('Pending', updated.Status__c);
        Assert.isNull(updated.Completed_Date__c); // date must be cleared when un-completing
    }

    // ─── createTask ───────────────────────────────────────────────────────────

    /** New tasks must be created with Completed__c = false and Status = Pending. */
    @IsTest
    static void testCreateTask_insertsWithCorrectDefaults() {
        Test.startTest();
        TaskController.createTask('Brand New Task');
        Test.stopTest();

        List<To_Do_Task__c> tasks = [SELECT Name, Completed__c, Status__c FROM To_Do_Task__c WHERE Name = 'Brand New Task'];
        Assert.areEqual(1, tasks.size());
        Assert.isFalse(tasks[0].Completed__c);
        Assert.areEqual('Pending', tasks[0].Status__c);
    }

    // ─── deleteTask ───────────────────────────────────────────────────────────

    /** The record must no longer exist in the database after deleteTask is called. */
    @IsTest
    static void testDeleteTask_removesRecord() {
        To_Do_Task__c task = [SELECT Id FROM To_Do_Task__c WHERE Name = 'Pending Task 1' LIMIT 1];

        Test.startTest();
        TaskController.deleteTask(task.Id);
        Test.stopTest();

        List<To_Do_Task__c> remaining = [SELECT Id FROM To_Do_Task__c WHERE Id = :task.Id];
        Assert.areEqual(0, remaining.size()); // list must be empty — record deleted
    }

    // ─── updateTaskName ───────────────────────────────────────────────────────

    /** The Name field must be updated to the new value after the call. */
    @IsTest
    static void testUpdateTaskName_updatesName() {
        To_Do_Task__c task = [SELECT Id FROM To_Do_Task__c WHERE Name = 'Pending Task 1' LIMIT 1];

        Test.startTest();
        TaskController.updateTaskName(task.Id, 'Updated Name');
        Test.stopTest();

        To_Do_Task__c updated = [SELECT Name FROM To_Do_Task__c WHERE Id = :task.Id];
        Assert.areEqual('Updated Name', updated.Name);
    }

    /** Passing an empty string must throw an AuraHandledException. */
    @IsTest
    static void testUpdateTaskName_emptyString_throwsException() {
        To_Do_Task__c task = [SELECT Id FROM To_Do_Task__c WHERE Name = 'Pending Task 1' LIMIT 1];

        Boolean exceptionThrown = false;
        Test.startTest();
        try {
            TaskController.updateTaskName(task.Id, '');
        } catch (Exception e) {
            exceptionThrown = true;
        }
        Test.stopTest();

        Assert.isTrue(exceptionThrown);
    }

    /** Passing whitespace-only must also throw — String.isBlank() treats it the same as empty. */
    @IsTest
    static void testUpdateTaskName_whitespaceOnly_throwsException() {
        To_Do_Task__c task = [SELECT Id FROM To_Do_Task__c WHERE Name = 'Pending Task 1' LIMIT 1];

        Boolean exceptionThrown = false;
        Test.startTest();
        try {
            TaskController.updateTaskName(task.Id, '   ');
        } catch (Exception e) {
            exceptionThrown = true;
        }
        Test.stopTest();

        Assert.isTrue(exceptionThrown);
    }
}