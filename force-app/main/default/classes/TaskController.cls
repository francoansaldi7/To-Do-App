/**
 * @description       :
 * @author            : ChangeMeIn@UserSettingsUnder.SFDoc
 * @group             :
 * @last modified on  : 03-01-2026
 * @last modified by  : ChangeMeIn@UserSettingsUnder.SFDoc
**/

// This class handles all the database work for the To Do app.
// The LWC components call these methods to read and write task records.
// "with sharing" means users can only see records they have access to.
public with sharing class TaskController {

    // Returns all tasks that are NOT completed for the current logged-in user.
    // cacheable=true lets the browser store the result temporarily to avoid
    // calling Salesforce again if nothing has changed.
    @AuraEnabled(cacheable=true)
    public static List<To_Do_Task__c> getPendingTasks() {
        return [
            SELECT Id, Name, Due_Date__c
            FROM To_Do_Task__c
            WHERE Completed__c = false
            AND OwnerId = :UserInfo.getUserId()  // only the current user's tasks
            ORDER BY CreatedDate DESC            // newest first
        ];
    }

    // Returns completed tasks. Accepts an optional filter:
    //   'WEEK'  → only tasks completed since the start of this week
    //   'MONTH' → only tasks completed since the start of this month
    //   anything else → all completed tasks
    @AuraEnabled(cacheable=true)
    public static List<To_Do_Task__c> getCompletedTasks(String filterType) {

        Date startDate; // will stay null if no filter is applied

        if (filterType == 'WEEK') {
            startDate = Date.today().toStartOfWeek();
        } else if (filterType == 'MONTH') {
            startDate = Date.today().toStartOfMonth();
        }

        // If a date range was set, filter by it; otherwise return everything
        if (startDate != null) {
            return [
                SELECT Id, Name, Completed_Date__c
                FROM To_Do_Task__c
                WHERE Status__c = 'Completed'
                AND OwnerId = :UserInfo.getUserId()
                AND Completed_Date__c >= :startDate  // only within the chosen period
                ORDER BY Completed_Date__c DESC NULLS LAST
            ];
        } else {
            return [
                SELECT Id, Name, Completed_Date__c
                FROM To_Do_Task__c
                WHERE Status__c = 'Completed'
                AND OwnerId = :UserInfo.getUserId()
                ORDER BY Completed_Date__c DESC NULLS LAST
            ];
        }
    }

    // Flips a task between Pending and Completed.
    // The ! operator means "opposite of" — so false becomes true and vice versa.
    // Note: when marking complete, the Completed_Date__c is set automatically
    // by the AssignTodaysDateToTask Flow, so we don't need to set it here.
    @AuraEnabled
    public static void toggleTaskStatus(Id taskId) {

        To_Do_Task__c t = [
            SELECT Id, Completed__c
            FROM To_Do_Task__c
            WHERE Id = :taskId
        ];

        t.Completed__c = !t.Completed__c; // flip the checkbox

        if (t.Completed__c) {
            // Task is now complete — the Flow handles setting the date
            t.Status__c = 'Completed';
        } else {
            // Task is being un-completed — clear the date and reset status
            t.Completed_Date__c = null;
            t.Status__c = 'Pending';
        }

        update t;
    }

    // Creates a brand new task with the given name.
    // All new tasks start as Pending (not completed).
    @AuraEnabled
    public static void createTask(String taskName) {

        To_Do_Task__c t = new To_Do_Task__c(
            Name = taskName,
            Completed__c = false,
            Status__c = 'Pending'
        );

        insert t;
    }

    // Permanently deletes a task by its ID.
    @AuraEnabled
    public static void deleteTask(Id taskId) {
        delete [SELECT Id FROM To_Do_Task__c WHERE Id = :taskId];
    }

    // Updates the name of an existing task.
    // Throws an error if the new name is blank or only whitespace.
    @AuraEnabled
    public static void updateTaskName(Id taskId, String newName) {

        if (String.isBlank(newName)) {
            throw new AuraHandledException('Task name cannot be empty');
        }

        // We can update without a full SELECT by just providing the Id
        update new To_Do_Task__c(
            Id = taskId,
            Name = newName
        );
    }
}