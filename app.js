import { readExpensesSafely, createBackup, prepareRestore, applyRestore, validateExpenseRecords } from './v2/data-safety.mjs';
import { dateKey, calendarDays, dayExpenses, dayTotal } from './v2/calendar.mjs';
import {CATEGORY_LIBRARY, canonicalCategory, categoryInfo, monthCategoryTotals, weekRecords} from './v2/categories.mjs';
import { calculateAmount, initializeCategoryControls } from './v2/form-controls.mjs';
import { prepareCSVImport, buildMergedExpenses } from './v2/csv-import.mjs';

const addExpenseButton = document.getElementById("add-expense-button");
const expenseForm = document.getElementById("expense-form");
const saveExpenseButton = document.getElementById("save-expense-button");

const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const noteInput = document.getElementById("note");
const dateInput = document.getElementById("date");
const categoryControls = initializeCategoryControls({storage:localStorage, categorySelect:categoryInput});
// Compact iPhone-safe arithmetic toolbar. Buttons keep the numeric keyboard
// usable while entering operations at the current caret position.
function insertAmountOperator(operator) {
    const value = amountInput.value;
    const start = amountInput.selectionStart ?? value.length;
    const end = amountInput.selectionEnd ?? start;
    const operators = '+−×÷*/-';
    if (!value.slice(0, start).trim()) {
        // There is no useful calculation before the first number.
        amountInput.focus({preventScroll:true});
        return;
    }
    let from = start;
    // Repeated operator taps replace the previous operator instead of
    // creating invalid input (e.g. 12+×).
    if (start === end && start > 0 && operators.includes(value[start - 1])) from = start - 1;
    const next = value.slice(0, from) + operator + value.slice(end);
    amountInput.value = next;
    amountInput.focus({preventScroll:true});
    amountInput.setSelectionRange(from + operator.length, from + operator.length);
    amountInput.dispatchEvent(new Event('input', {bubbles:true}));
}
document.querySelectorAll(".calculator-operator").forEach(button => {
    // Prevent the amount field from losing focus on desktop pointer use.
    // Touch clicks still work and focus the input again on iPhone.
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", () => insertAmountOperator(button.dataset.operator));
});
document.getElementById("calculate-amount").addEventListener("click",()=>{
    try {
        amountInput.value = String(calculateAmount(amountInput.value));
        amountInput.focus({preventScroll:true});
        amountInput.setSelectionRange(amountInput.value.length, amountInput.value.length);
    } catch(error) { alert(error.message); }
});
    const todayDate = new Date();
    const today = dateKey(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
    dateInput.value = today;

    const currentDate = new Date();

    let currentMonth = currentDate.getMonth();
    let currentYear = currentDate.getFullYear();

    const monthName = currentDate.toLocaleString("en-US", {
        month: "long"
    });

    document.getElementById("month-title").textContent =
        monthName + " " + currentYear;

// Load previously saved expenses.
// If there are none yet, start with an empty list.
let expenses;
try {
    expenses = readExpensesSafely(localStorage);
} catch (error) {
    // Fail closed: do not treat damaged existing expenses as an empty list.
    const warning = document.getElementById("data-safety-warning");
    warning.hidden = false;
    warning.textContent = "Your saved expenses could not be loaded safely: " +
        error.message + " No records were changed. Do not clear browser data.";
    document.getElementById("add-expense-button").disabled = true;
    document.getElementById("export-button").disabled = true;
    throw error; // Stop app initialization rather than risk overwriting records.
}

function persistExpenses(candidate) {
    validateExpenseRecords(candidate);
    // Replaces browser data only after validation; preserve old memory state on failure.
    localStorage.setItem("expenses", JSON.stringify(candidate));
    expenses = candidate;
}
function downloadJsonBackup() {
    const json = createBackup(localStorage);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Luy-Note-Backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const backupJsonButton = document.getElementById("backup-json-button");
const backupJsonStatus = document.getElementById("backup-json-status");
const restoreJsonFile = document.getElementById("restore-json-file");
const restoreJsonButton = document.getElementById("restore-json-button");
const restoreJsonStatus = document.getElementById("restore-json-status");
const restoreSafetyConfirmed = document.getElementById("restore-safety-confirmed");
let safetyBackupInitiated = false;
let preparedRestore = null;

backupJsonButton.addEventListener("click", function () {
    try {
        downloadJsonBackup();
        safetyBackupInitiated = true;
        backupJsonStatus.textContent = "Backup download started. Check that the JSON file was saved before restoring.";
    } catch (error) {
        backupJsonStatus.textContent = "Backup failed: " + error.message;
    }
});
restoreJsonFile.addEventListener("change", async function () {
    preparedRestore = null;
    restoreJsonButton.disabled = true;
    restoreJsonStatus.textContent = "";
    const file = restoreJsonFile.files?.[0];
    if (!file) return;
    try {
        // Reject unreasonable uploads before parsing; no storage writes here.
        if (file.size > 20 * 1024 * 1024) throw new Error("Backup exceeds 20 MB.");
        preparedRestore = prepareRestore(await file.text());
        restoreJsonStatus.textContent = "Validated backup: " +
            preparedRestore.expenseCount +
            " expenses. Restoring will REPLACE existing expense records and tree progress.";
    } catch (error) {
        restoreJsonStatus.textContent = "Cannot restore: " + error.message;
    }
    restoreJsonButton.disabled = !preparedRestore;
});
restoreJsonButton.addEventListener("click", function () {
    if (!preparedRestore) return;
    if (!safetyBackupInitiated || !restoreSafetyConfirmed.checked) {
        restoreJsonStatus.textContent = "First download and save a fresh JSON backup of your current data, then check the confirmation box.";
        return;
    }
    const count = preparedRestore.expenseCount;
    if (!window.confirm("Replace ALL current Luy Note expenses with " +
        count + " expenses from this backup? This will also replace existing tree progress.")) return;
    try {
        applyRestore(localStorage, preparedRestore, { confirmed: true, safetyCopySaved: true });
        restoreJsonStatus.textContent = "Restore completed. Reloading app.";
        window.location.reload();
    } catch (error) {
        restoreJsonStatus.textContent = "Restore failed: " + error.message;
    }
});

/* Merge old V1 monthly CSV exports into the same V2 expense history.
   This never replaces the existing array; backup first, preview, and confirm. */
const csvImportFile = document.getElementById("import-csv-file");
const csvImportPreview = document.getElementById("import-csv-preview");
const csvImportResult = document.getElementById("import-csv-result");
const csvImportBackupButton = document.getElementById("import-csv-backup");
const csvImportConfirmed = document.getElementById("import-csv-backup-confirmed");
const csvImportMergeButton = document.getElementById("import-csv-merge");
let csvImportText = null;
let csvPrepared = null;
let csvBackupInitiated = false;

function clearCSVImport() {
    csvPrepared = null;
    csvBackupInitiated = false;
    csvImportConfirmed.checked = false;
    csvImportBackupButton.disabled = true;
    csvImportMergeButton.disabled = true;
}
csvImportFile.addEventListener("change", async () => {
    clearCSVImport();
    csvImportResult.textContent = "";
    csvImportText = null;
    const file = csvImportFile.files?.[0];
    if (!file) {
        csvImportPreview.textContent = "Choose one CSV file to preview its transactions.";
        return;
    }
    try {
        if (file.size > 2 * 1024 * 1024) throw new Error("CSV exceeds 2 MB.");
        csvImportText = await file.text();
        csvPrepared = prepareCSVImport(csvImportText, expenses);
        csvImportPreview.textContent =
            "Found " + csvPrepared.incomingCount + " previous transactions. " +
            csvPrepared.matchedCount + " already match your saved expenses. " +
            csvPrepared.newCount + " new transaction(s) can be merged.";
        csvImportBackupButton.disabled = csvPrepared.newCount === 0;
        csvImportMergeButton.disabled = csvPrepared.newCount === 0;
        if (csvPrepared.newCount === 0) csvImportResult.textContent = "Your history already includes these transactions.";
    } catch (error) {
        clearCSVImport();
        csvImportPreview.textContent = "Cannot import CSV: " + error.message + " Your records were not changed.";
    }
});
csvImportBackupButton.addEventListener("click", () => {
    try {
        downloadJsonBackup();
        csvBackupInitiated = true;
        csvImportResult.textContent = "Safety backup download started. Check that the JSON file was saved before continuing.";
    } catch (error) {
        csvBackupInitiated = false;
        csvImportResult.textContent = "Backup failed: " + error.message;
    }
});
csvImportMergeButton.addEventListener("click", () => {
    if (!csvPrepared || csvPrepared.newCount === 0 || !csvImportText) return;
    if (!csvBackupInitiated || !csvImportConfirmed.checked) {
        csvImportResult.textContent = "First download and save the JSON safety backup, then check the confirmation box.";
        return;
    }
    let latest;
    try {
        latest = prepareCSVImport(csvImportText, expenses);
    } catch (error) {
        clearCSVImport();
        csvImportResult.textContent = "Please choose the CSV again: " + error.message;
        return;
    }
    if (!latest.newCount) {
        clearCSVImport();
        csvImportResult.textContent = "These transactions are already in your history.";
        return;
    }
    if (!window.confirm("Add " + latest.newCount + " previous transactions to your existing expense history? Your current transactions will be kept.")) return;
    try {
        const merged = buildMergedExpenses(expenses, latest);
        persistExpenses(merged);
        updateTotals();
        displayHistory();
        if (historyOpen) renderFullHistory();
        csvImportPreview.textContent = "Imported " + latest.newCount + " expense(s) into your combined history.";
        csvImportResult.textContent = "Import complete. Your current expenses remain in place.";
        clearCSVImport();
        csvImportFile.value = "";
        csvImportText = null;
    } catch (error) {
        csvImportResult.textContent = "Import failed: " + error.message + " Previous records were not replaced.";
    }
});

let editingIndex = null;
let historyOpen = false;
let historyReturnOnSave = false;
let historyYear = currentYear;
let historyMonth = currentMonth;
let selectedHistoryDate = dateKey(currentYear, currentMonth, currentDate.getDate());
let previewExpanded = false;

function cancelExpenseForm() {
    // Cancel only the unsaved draft; neither expenses nor tree progress is written.
    expenseForm.classList.add("hidden");
    categoryControls.closePicker();
    amountInput.blur();
    noteInput.blur();
    dateInput.blur();
    editingIndex = null;
    historyReturnOnSave = false;
    saveExpenseButton.textContent = "Save Expense";
    amountInput.value = "";
    noteInput.value = "";
    dateInput.value = today;
    categoryControls.setEditingCategory(null);
    if (historyOpen) {
        document.getElementById("selected-day-detail").scrollIntoView({behavior:"smooth",block:"start"});
    } else {
        window.scrollTo({top:0,behavior:"smooth"});
    }
}
document.getElementById("close-expense-form").addEventListener("click", cancelExpenseForm);
document.getElementById("cancel-expense-button").addEventListener("click", cancelExpenseForm);

addExpenseButton.addEventListener("click", function () {
    editingIndex = null;
    historyReturnOnSave = false;

    amountInput.value = "";
    noteInput.value = "";
    dateInput.value = today;
    categoryControls.setEditingCategory(null);

    saveExpenseButton.textContent = "Save Expense";

    expenseForm.classList.remove("hidden");

    expenseForm.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    amountInput.focus();
});

saveExpenseButton.addEventListener("click", function () {

    let amount;
    try{amount = calculateAmount(amountInput.value);}
    catch(error){alert(error.message);return;}
    const category = categoryInput.value;
    const note = noteInput.value;
    const date = dateInput.value;

    if (!Number.isFinite(amount) || amount <= 0) {
        alert("Please enter an amount.");
        return;
    }

    if (!date) {
        alert("Please select a date.");
        return;
    }

    // New records get IDs. Editing keeps any existing ID, including V1
    // records that have not yet been migrated.
    const existingEdit=editingIndex === null ? null : expenses[editingIndex];
    // Editing an unchanged legacy label never silently renames stored records.
    const storedCategory=existingEdit && canonicalCategory(existingEdit.category)===category
        ? existingEdit.category : category;
    const newExpense = {
        amount: amount, category: storedCategory, note: note, date: date
    };
    const candidate = expenses.slice();
    if (editingIndex === null) {
        newExpense.id = crypto.randomUUID();
        candidate.push(newExpense);
    } else {
        const existing = candidate[editingIndex];
        if (!existing) {
            alert("The selected expense could not be found. No changes were made.");
            return;
        }
        // Keep any existing ID and any additional fields we did not edit.
        // This protects older data and future metadata from disappearing.
        candidate[editingIndex] = { ...existing, ...newExpense };
    }
    try {
        persistExpenses(candidate);
    } catch (error) {
        alert("Unable to save expense. Your previous data was not changed. " + error.message);
        return;
    }
    editingIndex = null;
    saveExpenseButton.textContent = "Save Expense";
    
    // V2 keeps historical V1 tree progress untouched; its companion is hidden.
    updateTotals();
    displayHistory();
    if (historyOpen) renderFullHistory();

    amountInput.value = "";
    noteInput.value = "";
    dateInput.value = today;

    expenseForm.classList.add("hidden");

    if (historyReturnOnSave) {
        historyReturnOnSave = false;
        renderFullHistory();
        document.getElementById("selected-day-detail").scrollIntoView({behavior:"smooth",block:"start"});
    } else {
        window.scrollTo({top: 0, behavior: "smooth"});
    }

    const saveToast = document.getElementById("save-toast");

    saveToast.classList.remove("hidden");

    setTimeout(function () {
        saveToast.classList.add("hidden");
    }, 1800);
});


function updateTotals() {
    const monthlyEntries = expenses.filter(item => item.date.startsWith(
        String(currentYear) + "-" + String(currentMonth + 1).padStart(2,"0") + "-"
    ));
    const monthlyTotal = monthlyEntries.reduce((sum,item) => sum + item.amount, 0);
    const weeks = [0,0,0,0,0];
    for (const item of monthlyEntries) {
        const weekIndex = Math.floor((Number(item.date.slice(-2))-1)/7);
        if (weekIndex>=0 && weekIndex<5) weeks[weekIndex]+=item.amount;
    }
    const categoryTotals = monthCategoryTotals(expenses,currentYear,currentMonth);
    updateSpendingVisual(categoryTotals, monthlyTotal);
    document.getElementById("total-amount").textContent = monthlyTotal.toFixed(2);
    // Original category summary nodes remain hidden in CSS, but populated for compatibility.
    for(const category of ["Food","Drinks","Transport","Shopping","Bills","Health","Learning","Other"]){
        const key=canonicalCategory(category);
        const result=categoryTotals.find(entry=>entry.key===key);
        const id=category.toLowerCase()+"-total";
        const node=document.getElementById(id);
        if(node)node.textContent=(result?.amount||0).toFixed(2);
    }
    for(let i=0;i<5;i++)document.getElementById("week-"+(i+1)+"-total").textContent=weeks[i].toFixed(2);
    renderCalendarPreview();
}
updateTotals();

const weekRows = document.querySelectorAll(".week-row");
const weekDetail = document.getElementById("week-detail");

    const weekDetailOverlay =
    document.getElementById("week-detail-overlay");

    const closeWeekDetailButton =
    document.getElementById("close-week-detail");

weekRows.forEach(function (row) {

    row.addEventListener("click", function () {

        const selectedWeek = Number(row.dataset.week);

        showWeekDetail(selectedWeek);
    });

});

function createDetailTransaction(item, showDate=false) {
    const record=item.expense;
    const row=document.createElement("article");
    row.className="detail-transaction";
    const head=document.createElement("div");
    head.className="transaction-head";
    const info=categoryInfo(record.category);
    const name=document.createElement("strong");
    name.className="transaction-name";
    name.textContent=info.icon+" "+info.key;
    const amount=document.createElement("strong");
    amount.className="transaction-amount";
    amount.textContent="$"+record.amount.toFixed(2);
    head.append(name,amount);
    row.appendChild(head);
    if(record.note||showDate){
        const desc=document.createElement("p");
        desc.textContent=[showDate?record.date:"",record.note].filter(Boolean).join(" · ");
        row.appendChild(desc);
    }
    const actions=document.createElement("div");
    actions.className="detail-transaction-actions";
    const edit=document.createElement("button");
    edit.type="button";
    edit.textContent="Edit";
    edit.addEventListener("click",()=>{
        closeCategoryDetail();
        weekDetailOverlay.classList.add("hidden");
        openExpenseEditor(item.index);
    });
    const remove=document.createElement("button");
    remove.type="button";
    remove.textContent="Delete";
    remove.addEventListener("click",()=>{
        deleteExpenseByIndex(item.index);
        if(activeCategoryDetail)showCategoryDetail(activeCategoryDetail);
        if(activeWeekDetail)showWeekDetail(activeWeekDetail);
    });
    actions.append(edit,remove);
    row.appendChild(actions);
    return row;
}
let activeCategoryDetail=null;
let activeWeekDetail=null;
function closeCategoryDetail() {
    document.getElementById("category-detail-overlay").classList.add("hidden");
    activeCategoryDetail=null;
}
function showCategoryDetail(category) {
    activeCategoryDetail=category;
    const info=categoryInfo(category);
    const prefix=String(currentYear)+"-"+String(currentMonth+1).padStart(2,"0")+"-";
    const matching=expenses.map((expense,index)=>({expense,index}))
        .filter(item=>item.expense.date.startsWith(prefix)&&canonicalCategory(item.expense.category)===info.key)
        .sort((a,b)=>b.expense.date.localeCompare(a.expense.date)||b.index-a.index);
    document.getElementById("category-detail-title").textContent=info.icon+" "+info.key;
    document.getElementById("category-detail-subtitle").textContent=new Date(currentYear,currentMonth,1).toLocaleString("en-US",{month:"long",year:"numeric"});
    document.getElementById("category-detail-total").textContent="Total: $"+matching.reduce((sum,item)=>sum+item.expense.amount,0).toFixed(2);
    const list=document.getElementById("category-detail-transactions");
    list.replaceChildren();
    if(!matching.length){const p=document.createElement("p");p.textContent="No expenses recorded here.";list.appendChild(p);}
    for(const item of matching)list.appendChild(createDetailTransaction(item,true));
    document.getElementById("category-detail-overlay").classList.remove("hidden");
}
function showWeekDetail(selectedWeek) {
    activeWeekDetail=selectedWeek;
    const records=weekRecords(expenses,currentYear,currentMonth,selectedWeek);
    document.getElementById("week-detail-title").textContent="Week "+selectedWeek;
    document.getElementById("week-detail-total").textContent=records.reduce((sum,item)=>sum+item.expense.amount,0).toFixed(2);
    const list=document.getElementById("week-detail-transactions");
    list.replaceChildren();
    if(!records.length){const p=document.createElement("p");p.textContent="No expenses recorded here.";list.appendChild(p);}
    let lastDate="";
    for(const item of records){
        if(item.expense.date!==lastDate){
            lastDate=item.expense.date;
            const dailyTotal=records.filter(x=>x.expense.date===lastDate).reduce((sum,x)=>sum+x.expense.amount,0);
            const heading=document.createElement("h4");
            heading.className="week-day-group";
            heading.textContent=new Date(lastDate+"T00:00:00").toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})+" · $"+dailyTotal.toFixed(2);
            list.appendChild(heading);
        }
        list.appendChild(createDetailTransaction(item));
    }
    weekDetailOverlay.classList.remove("hidden");
}
document.getElementById("close-category-detail").addEventListener("click",closeCategoryDetail);
document.getElementById("category-detail-overlay").addEventListener("click",event=>{
    if(event.target.id==="category-detail-overlay")closeCategoryDetail();
});
document.getElementById("recent-view-history").addEventListener("click",()=>openHistory());
document.getElementById("close-week-detail").addEventListener("click",()=>{
    activeWeekDetail=null;
    weekDetailOverlay.classList.add("hidden");
});
weekDetailOverlay.addEventListener("click",event=>{
    if(event.target===weekDetailOverlay){
        activeWeekDetail=null;
        weekDetailOverlay.classList.add("hidden");
    }
});

function displayHistory() {

    const historyContainer = document.getElementById("expense-history");

    historyContainer.innerHTML = "";

    const currentMonthExpenses = expenses
        .map(function (expense, index) {
            return {
                expense: expense,
                originalIndex: index
            };
        })
        .filter(function (item) {

            const expenseDate =
                new Date(item.expense.date + "T00:00:00");

            return (
                expenseDate.getMonth() === currentMonth &&
                expenseDate.getFullYear() === currentYear
            );
        })
        .sort((a,b) =>
            b.expense.date.localeCompare(a.expense.date) ||
            b.originalIndex - a.originalIndex
        )
        .slice(0, 3);

    currentMonthExpenses.forEach(function (item) {

        const expense = item.expense;

        const expenseItem = document.createElement("div");

        const expenseDate = new Date(expense.date + "T00:00:00");

        const friendlyDate = expenseDate.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric"
        }); 

        const heading = document.createElement("div");
        heading.className = "transaction-head";
        const name = document.createElement("strong");
        name.className = "transaction-name";
        name.textContent = categoryInfo(expense.category).icon + " " + categoryInfo(expense.category).key;
        const amount = document.createElement("strong");
        amount.className = "transaction-amount";
        amount.textContent = "$" + expense.amount.toFixed(2);
        heading.append(name, amount);
        expenseItem.appendChild(heading);
        const dateText = document.createElement("p");
        dateText.textContent = friendlyDate;
        expenseItem.appendChild(dateText);
        if (expense.note) {
            const noteText = document.createElement("p");
            noteText.textContent = expense.note;
            expenseItem.appendChild(noteText);
        }
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "edit-expense-button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => openExpenseEditor(item.originalIndex));
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-expense-button";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", () => deleteExpenseByIndex(item.originalIndex));
        expenseItem.append(editButton, deleteButton);

        historyContainer.appendChild(expenseItem);
    });
}

displayHistory();

const previousMonthButton =
    document.getElementById("previous-month-button");

const nextMonthButton =
    document.getElementById("next-month-button");


previousMonthButton.addEventListener("click", function () {

    currentMonth = currentMonth - 1;

    if (currentMonth < 0) {
        currentMonth = 11;
        currentYear = currentYear - 1;
    }

    changeMonth();
});


nextMonthButton.addEventListener("click", function () {

    currentMonth = currentMonth + 1;

    if (currentMonth > 11) {
        currentMonth = 0;
        currentYear = currentYear + 1;
    }

    changeMonth();
});

function changeMonth() {

    const viewedDate = new Date(currentYear, currentMonth, 1);

    const viewedMonthName = viewedDate.toLocaleString("en-US", {
        month: "long"
    });

    document.getElementById("month-title").textContent =
        viewedMonthName + " " + currentYear;

        const lastDayOfMonth =
            new Date(currentYear, currentMonth + 1, 0).getDate();

        const week5Label =
            document.getElementById("week-5-label");

        if (lastDayOfMonth >= 29) {
            week5Label.textContent =
                "29–" + lastDayOfMonth;
        } else {
            week5Label.textContent = "";
        }

    updateTotals();
    displayHistory();
    renderCalendarPreview();

    weekDetailOverlay.classList.add("hidden");
}


/* V2 calendar and date-based expense history (read-only until Save/Delete). */
function calendarMonthLabel(year, month) {
    return new Date(year, month, 1).toLocaleString("en-US", {month:"long",year:"numeric"});
}
function renderCalendarGrid(container, year, month, onDaySelect, selectedKey = null) {
    container.replaceChildren();
    const now = new Date();
    const todayKey = dateKey(now.getFullYear(),now.getMonth(),now.getDate());
    for (const entry of calendarDays(year, month, expenses)) {
        if (!entry) {
            const blank = document.createElement("span");
            blank.className = "calendar-spacer";
            blank.setAttribute("aria-hidden","true");
            container.appendChild(blank);
            continue;
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "calendar-day";
        if (entry.key === selectedKey) button.classList.add("selected");
        if (entry.key === todayKey) button.classList.add("today");
        button.setAttribute("aria-label",entry.key+(entry.hasExpenses?", $"+entry.total.toFixed(2)+" spent":", no expenses"));
        button.setAttribute("aria-pressed",String(entry.key===selectedKey));
        const number = document.createElement("span");
        number.className = "calendar-day-number";
        number.textContent = entry.day;
        button.appendChild(number);
        if (entry.hasExpenses) {
            const total = document.createElement("small");
            total.className = "calendar-day-total";
            total.textContent = "$"+entry.total.toFixed(2);
            button.appendChild(total);
        }
        button.addEventListener("click",()=>onDaySelect(entry.key));
        container.appendChild(button);
    }
}
function renderCalendarPreview() {
    const summary = document.getElementById("calendar-preview-summary");
    const spentDays = calendarDays(currentYear,currentMonth,expenses).filter(item=>item&&item.hasExpenses);
    summary.textContent = spentDays.length===0
        ? "No expenses recorded in "+calendarMonthLabel(currentYear,currentMonth)+"."
        : spentDays.length+" day"+(spentDays.length===1?"":"s")+" with recorded spending this month.";
    document.getElementById("preview-calendar-body").classList.toggle("hidden",!previewExpanded);
    const toggle = document.getElementById("toggle-calendar-preview");
    toggle.textContent = previewExpanded?"Hide Calendar":"Show Calendar";
    toggle.setAttribute("aria-expanded",String(previewExpanded));
    if (previewExpanded) renderCalendarGrid(document.getElementById("preview-calendar-grid"),currentYear,currentMonth,key=>openHistory(key));
}
function openHistory(key=null) {
    historyOpen=true;
    document.body.classList.add("history-open");
    if(key) {
        selectedHistoryDate=key;
        const [year,month]=key.split("-").map(Number);
        historyYear=year;historyMonth=month-1;
    } else {
        const now=new Date();
        historyYear=now.getFullYear();historyMonth=now.getMonth();
        selectedHistoryDate=dateKey(historyYear,historyMonth,now.getDate());
    }
    renderFullHistory();
    window.scrollTo({top:0,behavior:"smooth"});
}
function closeHistory() {
    historyOpen=false;
    historyReturnOnSave=false;
    document.body.classList.remove("history-open");
    expenseForm.classList.add("hidden");
    editingIndex=null;
    saveExpenseButton.textContent="Save Expense";
    renderCalendarPreview();
    window.scrollTo({top:0,behavior:"smooth"});
}
function changeHistoryMonth(delta) {
    const first=new Date(historyYear,historyMonth+delta,1);
    historyYear=first.getFullYear();
    historyMonth=first.getMonth();
    selectedHistoryDate=dateKey(historyYear,historyMonth,1);
    renderFullHistory();
}
function openExpenseEditor(originalIndex) {
    const expense=expenses[originalIndex];
    if(!expense)return;
    editingIndex=originalIndex;
    amountInput.value=expense.amount;
    categoryControls.setEditingCategory(expense.category);
    categoryInput.value=canonicalCategory(expense.category);
    categoryControls.renderPicker();
    noteInput.value=expense.note;
    dateInput.value=expense.date;
    saveExpenseButton.textContent="Update Expense";
    historyReturnOnSave=historyOpen;
    expenseForm.classList.remove("hidden");
    expenseForm.scrollIntoView({behavior:"smooth",block:"start"});
}
function deleteExpenseByIndex(originalIndex) {
    if(!expenses[originalIndex]||!window.confirm("Delete this expense?"))return;
    try{persistExpenses(expenses.filter((_,index)=>index!==originalIndex));}
    catch(error){alert("Unable to delete expense: "+error.message);return;}
    updateTotals();displayHistory();renderFullHistory();
}
function renderFullHistory() {
    if(!historyOpen)return;
    document.getElementById("history-month-title").textContent=calendarMonthLabel(historyYear,historyMonth);
    renderCalendarGrid(document.getElementById("full-calendar-grid"),historyYear,historyMonth,key=>{
        selectedHistoryDate=key;renderFullHistory();
    },selectedHistoryDate);
    const date=new Date(selectedHistoryDate+"T00:00:00");
    document.getElementById("selected-day-title").textContent=date.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
    document.getElementById("selected-day-total").textContent="Total spent: $"+dayTotal(expenses,selectedHistoryDate).toFixed(2);
    const list=document.getElementById("selected-day-expenses");
    list.replaceChildren();
    const items=dayExpenses(expenses,selectedHistoryDate);
    if(!items.length) {
        const empty=document.createElement("p");
        empty.className="empty-day-message";
        empty.textContent="No expenses recorded for this day.";
        list.appendChild(empty);
    }
    for(const item of items) {
        const row=document.createElement("article");
        row.className="daily-expense-item";
        const heading=document.createElement("div");
        heading.className="transaction-head";
        const name=document.createElement("strong");
        name.className="transaction-name";
        name.textContent=categoryInfo(item.expense.category).icon+" "+categoryInfo(item.expense.category).key;
        const amount=document.createElement("strong");
        amount.className="transaction-amount";
        amount.textContent="$"+item.expense.amount.toFixed(2);
        heading.append(name,amount);
        row.appendChild(heading);
        if(item.expense.note){
            const note=document.createElement("p");
            note.textContent=item.expense.note;
            row.appendChild(note);
        }
        const actions=document.createElement("div");
        actions.className="daily-expense-actions";
        const edit=document.createElement("button");
        edit.type="button";edit.textContent="Edit";
        edit.addEventListener("click",()=>openExpenseEditor(item.index));
        const remove=document.createElement("button");
        remove.type="button";remove.textContent="Delete";
        remove.addEventListener("click",()=>deleteExpenseByIndex(item.index));
        actions.append(edit,remove);row.appendChild(actions);list.appendChild(row);
    }
}
document.getElementById("toggle-calendar-preview").addEventListener("click",()=>{
    previewExpanded=!previewExpanded;renderCalendarPreview();
});
document.getElementById("open-history-button").addEventListener("click",()=>openHistory());
document.getElementById("close-history-button").addEventListener("click",closeHistory);
document.getElementById("history-previous-month").addEventListener("click",()=>changeHistoryMonth(-1));
document.getElementById("history-next-month").addEventListener("click",()=>changeHistoryMonth(1));
document.getElementById("add-selected-day-expense").addEventListener("click",()=>{
    editingIndex=null;
    amountInput.value="";noteInput.value="";
    dateInput.value=selectedHistoryDate;
    categoryControls.setEditingCategory(null);
    saveExpenseButton.textContent="Save Expense";
    historyReturnOnSave=true;
    expenseForm.classList.remove("hidden");
    expenseForm.scrollIntoView({behavior:"smooth",block:"start"});
});
renderCalendarPreview();

/* =========================
   EXPORT MONTHLY CSV
   ========================= */

const exportButton = document.getElementById("export-button");

exportButton.addEventListener("click", function () {

    const monthExpenses = expenses.filter(function (expense) {
        const expenseDate = new Date(expense.date + "T00:00:00");

        return (
            expenseDate.getMonth() === currentMonth &&
            expenseDate.getFullYear() === currentYear
        );
    });

    if (monthExpenses.length === 0) {
        alert("There are no expenses to export for this month.");
        return;
    }

    const categoryTotals = {
        Food: 0,
        Drinks: 0,
        Transport: 0,
        Shopping: 0,
        Bills: 0,
        Health: 0,
        Learning: 0,
        Other: 0
    };

    let monthlyTotal = 0;

    monthExpenses.forEach(function (expense) {
        monthlyTotal += expense.amount;

        if (categoryTotals[expense.category] !== undefined) {
            categoryTotals[expense.category] += expense.amount;
        }
    });

    const viewedDate = new Date(currentYear, currentMonth, 1);

    const monthName = viewedDate.toLocaleString("en-US", {
        month: "long"
    });

    let csv = "";

    csv += "LUY NOTE - " + monthName + " " + currentYear + "\n\n";

    csv += "MONTHLY TOTAL\n";
    csv += monthlyTotal.toFixed(2) + "\n\n";

    csv += "CATEGORY SUMMARY\n";
    csv += "Category,Amount\n";

    Object.keys(categoryTotals).forEach(function (category) {
        csv += category + "," +
            categoryTotals[category].toFixed(2) + "\n";
    });

    csv += "\nEXPENSES\n";
    csv += "Date,Category,Amount,Note\n";

    monthExpenses.forEach(function (expense) {

        const safeNote = (expense.note || "")
            .replace(/"/g, '""');

        csv +=
            expense.date + "," +
            expense.category + "," +
            expense.amount.toFixed(2) + ',"' +
            safeNote + '"\n';
    });

    const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
    });

    const downloadLink = document.createElement("a");

    downloadLink.href = URL.createObjectURL(blob);

    downloadLink.download =
        "Luy-Note-" + monthName + "-" + currentYear + ".csv";

    downloadLink.click();

    URL.revokeObjectURL(downloadLink.href);
});

function updateSpendingVisual(categoryTotals,monthlyTotal) {
    const container=document.getElementById("spending-bars");
    container.replaceChildren();
    if(!categoryTotals.length){
        const empty=document.createElement("p");
        empty.className="empty-day-message";
        empty.textContent="No expenses recorded in this month.";
        container.appendChild(empty);
    }
    for(const entry of categoryTotals){
        const percentage=monthlyTotal>0?entry.amount/monthlyTotal*100:0;
        const button=document.createElement("button");
        button.type="button";
        button.className="spending-bar-row category-detail-button";
        button.setAttribute("aria-label",entry.key+", $"+entry.amount.toFixed(2)+", "+percentage.toFixed(1)+"%. View transactions");
        button.addEventListener("click",()=>showCategoryDetail(entry.key));
        const info=document.createElement("div");
        info.className="spending-bar-info";
        const label=document.createElement("span");
        label.textContent=entry.icon+" "+entry.key;
        const values=document.createElement("span");
        values.className="category-amount";
        const amount=document.createElement("strong");
        amount.textContent="$"+entry.amount.toFixed(2);
        const share=document.createElement("small");
        share.textContent=percentage.toFixed(1)+"%";
        values.append(amount,share);
        info.append(label,values);
        const track=document.createElement("div");
        track.className="spending-bar-track";
        const fill=document.createElement("div");
        fill.className="spending-bar-fill";
        fill.style.width=percentage.toFixed(2)+"%";
        fill.style.backgroundColor=entry.color;
        track.appendChild(fill);
        button.append(info,track);
        container.appendChild(button);
    }
}

/* =========================
   TREE COMPANION POPUP
   ========================= */

const treeCompanion =
    document.getElementById("tree-companion");

const treePopupOverlay =
    document.getElementById("tree-popup-overlay");

const closeTreePopupButton =
    document.getElementById("close-tree-popup");

const checkInButton =
    document.getElementById("check-in-button");

let treeProgress = JSON.parse(
    localStorage.getItem("treeProgress")
) || {
    lastCheckIn: null,
    currentStreak: 0,
    longestStreak: 0,
    totalCheckInDays: 0
};

    // Preserve the existing tree progress exactly as stored in V1.\n
treeCompanion.addEventListener("click", function () {

    if (treeWasDragged === true) {
        treeWasDragged = false;
        return;
    }

    treePopupOverlay.classList.remove("hidden");
});


closeTreePopupButton.addEventListener("click", function () {
    treePopupOverlay.classList.add("hidden");
});


treePopupOverlay.addEventListener("click", function (event) {

    if (event.target === treePopupOverlay) {
        treePopupOverlay.classList.add("hidden");
    }

});

function checkInToday() {

    const todayDate = new Date();
    const today = dateKey(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());

    if (treeProgress.lastCheckIn === today) {
        updateTreeDisplay();
        return;
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const yesterdayString =
        yesterday.toLocaleDateString("en-CA");

    if (treeProgress.lastCheckIn === yesterdayString) {

        treeProgress.currentStreak =
            treeProgress.currentStreak + 1;

    } else {

        treeProgress.currentStreak = 1;

    }

    if (
        treeProgress.currentStreak >
        treeProgress.longestStreak
    ) {
        treeProgress.longestStreak =
            treeProgress.currentStreak;
    }

    treeProgress.lastCheckIn = today;

    treeProgress.totalCheckInDays =
        treeProgress.totalCheckInDays + 1;

    localStorage.setItem(
        "treeProgress",
        JSON.stringify(treeProgress)
    );

    updateTreeDisplay();
}


checkInButton.addEventListener("click", function () {
    checkInToday();
});

function updateTreeDisplay() {

    const todayDate = new Date();
    const today = dateKey(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());

    const growingDaysText =
        treeProgress.currentStreak === 1
            ? "1 Growing Day"
            : treeProgress.currentStreak + " Growing Days";

    const daysTogetherText =
        treeProgress.totalCheckInDays === 1
            ? "1 Day Together"
            : treeProgress.totalCheckInDays + " Days Together";

    document.getElementById("growing-days-text").textContent =
        growingDaysText;

    document.getElementById("days-together-text").textContent =
        daysTogetherText;

        let treeEmoji = "🌱";
        let treeStage = "Seedling";
        let treeMessage = "We're just getting started.";

        if (treeProgress.totalCheckInDays >= 30) {
            treeEmoji = "🌳✨";
            treeStage = "Happy Tree";
            treeMessage = "Look how far we've grown.";
        } else if (treeProgress.totalCheckInDays >= 14) {
            treeEmoji = "🌳";
            treeStage = "Young Tree";
            treeMessage = "You've been showing up.";
        } else if (treeProgress.totalCheckInDays >= 7) {
            treeEmoji = "🪴";
            treeStage = "Little Plant";
            treeMessage = "Your little habit is taking root.";
        } else if (treeProgress.totalCheckInDays >= 3) {
            treeEmoji = "🌿";
            treeStage = "Sprout";
            treeMessage = "Look at us growing.";
        }

document.getElementById("tree-character").textContent =
    treeEmoji;

    treeCompanion.textContent = treeEmoji;

document.getElementById("tree-stage").textContent =
    treeStage;

document.getElementById("tree-message").textContent =
    treeMessage;

    if (treeProgress.lastCheckIn === today) {
        checkInButton.textContent = "Checked in today ✓";
        checkInButton.disabled = true;
    } else {
        checkInButton.textContent = "Check in today ✓";
        checkInButton.disabled = false;
    }

}

updateTreeDisplay();

const savedTreePosition =
    localStorage.getItem("treePosition");

if (savedTreePosition) {
    treeCompanion.style.top = savedTreePosition;
    treeCompanion.style.bottom = "auto";
}

let isDraggingTree = false;
let treeWasDragged = false;
let treeStartY = 0;

treeCompanion.addEventListener("pointerdown", function (event) {
    isDraggingTree = true;
    treeWasDragged = false;
    treeStartY = event.clientY;
});

document.addEventListener("pointermove", function (event) {

    if (isDraggingTree === false) {
        return;
    }

    const distanceMoved =
    Math.abs(event.clientY - treeStartY);

    if (distanceMoved > 5) {
        treeWasDragged = true;
    }

document.addEventListener("pointerup", function () {

    if (isDraggingTree === true) {

        localStorage.setItem(
            "treePosition",
            treeCompanion.style.top
        );

    }

    isDraggingTree = false;
});

    const treeHeight = treeCompanion.offsetHeight;

    let newTop =
        event.clientY - (treeHeight / 2);

    const minimumTop = 10;

    const maximumTop =
        window.innerHeight - treeHeight - 10;

    newTop = Math.max(
        minimumTop,
        Math.min(newTop, maximumTop)
    );

    treeCompanion.style.top = newTop + "px";
    treeCompanion.style.bottom = "auto";
});