import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type FilterTab = 'today' | 'all' | 'pending' | 'formation';
type ScheduleChoice = 'today' | 'date' | 'none';

interface Task {
  id: string;
  title: string;
  scheduleChoice: ScheduleChoice;
  isoDate: string | null; // Format YYYY-MM-DD ou null si sans date précise
  color: string;
  createdAt: number;
  isFormation?: boolean;
}

interface CompletedTask {
  id: string;
  title: string;
  completedDate: string; // Format JJ/MM/AAAA
  completedAt: number;
  isFormation?: boolean;
}

const STORAGE_KEY = '@dhia_tasks_local_v4';
const COMPLETED_STORAGE_KEY = '@dhia_completed_tasks_v1';

const TASK_COLORS = [
  '#007AFF', // Bleu iOS
  '#5856D6', // Indigo
  '#AF52DE', // Violet
  '#FF2D55', // Rose framboise
  '#FF9500', // Orange vif
  '#34C759', // Vert émeraude
  '#00C7BE', // Turquoise
  '#FF3B30', // Rouge corail
  '#32ADE6', // Bleu ciel
  '#A2845E', // Bronze doré
];

// Convertir un objet Date en "YYYY-MM-DD" (heure locale)
const dateToLocalISO = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Formater "YYYY-MM-DD" en "JJ/MM/AAAA"
const formatISOToFrench = (iso: string): string => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export default function TaskManagerScreen() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [completedTasks, setCompletedTasks] = useState<CompletedTask[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>('today');
  const [isLoaded, setIsLoaded] = useState(false);
  const [todayISO, setTodayISO] = useState<string>(dateToLocalISO(new Date()));

  // États du Modal d'ajout de tâche
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [isAddingFormation, setIsAddingFormation] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [scheduleChoice, setScheduleChoice] = useState<ScheduleChoice>('today');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // États du Menu d'action quand on clique sur une tâche
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState<Date>(new Date());

  // État du Modal d'historique des tâches faites
  const [historyModalVisible, setHistoryModalVisible] = useState(false);

  // État du menu d'export PDF
  const [pdfModalVisible, setPdfModalVisible] = useState(false);

  // Chargement initial depuis la mémoire locale de l'iPhone
  useEffect(() => {
    const loadData = async () => {
      try {
        const [tasksJson, completedJson] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(COMPLETED_STORAGE_KEY),
        ]);
        if (tasksJson != null) {
          setTasks(JSON.parse(tasksJson));
        }
        if (completedJson != null) {
          setCompletedTasks(JSON.parse(completedJson));
        }
      } catch (e) {
        console.error('Erreur chargement local:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    loadData();
  }, []);

  // Vérification automatique du changement de jour
  useEffect(() => {
    const interval = setInterval(() => {
      const current = dateToLocalISO(new Date());
      if (current !== todayISO) {
        setTodayISO(current);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [todayISO]);

  // Sauvegarde locale automatique des tâches actives
  useEffect(() => {
    if (!isLoaded) return;
    const saveTasks = async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      } catch (e) {
        console.error('Erreur sauvegarde locale:', e);
      }
    };
    saveTasks();
  }, [tasks, isLoaded]);

  // Sauvegarde locale automatique des tâches faites
  useEffect(() => {
    if (!isLoaded) return;
    const saveCompleted = async () => {
      try {
        await AsyncStorage.setItem(
          COMPLETED_STORAGE_KEY,
          JSON.stringify(completedTasks)
        );
      } catch (e) {
        console.error('Erreur sauvegarde historique:', e);
      }
    };
    saveCompleted();
  }, [completedTasks, isLoaded]);

  const pickRandomColor = (): string => {
    const lastColor = tasks.length > 0 ? tasks[0].color : null;
    const available = TASK_COLORS.filter((c) => c !== lastColor);
    return available[Math.floor(Math.random() * available.length)];
  };

  // --- AJOUT D'UNE NOUVELLE TÂCHE ---
  const openAddModal = () => {
    setTaskTitle('');
    setIsAddingFormation(activeTab === 'formation');
    setScheduleChoice('today');
    setSelectedDate(new Date());
    setAddModalVisible(true);
  };

  const onAddDateChange = (_event: DateTimePickerEvent, date?: Date) => {
    if (date) {
      setSelectedDate(date);
    }
  };

  const handleCreateTask = () => {
    const trimmed = taskTitle.trim();
    if (!trimmed) return;

    if (isAddingFormation) {
      const newFormationTask: Task = {
        id: Date.now().toString(),
        title: trimmed,
        scheduleChoice: 'none',
        isoDate: null,
        color: '#AF52DE',
        createdAt: Date.now(),
        isFormation: true,
      };
      setTasks([newFormationTask, ...tasks]);
      setAddModalVisible(false);
      return;
    }

    let isoDate: string | null = null;
    if (scheduleChoice === 'today') {
      isoDate = todayISO;
    } else if (scheduleChoice === 'date') {
      isoDate = dateToLocalISO(selectedDate);
    }

    const newTask: Task = {
      id: Date.now().toString(),
      title: trimmed,
      scheduleChoice,
      isoDate,
      color: pickRandomColor(),
      createdAt: Date.now(),
      isFormation: false,
    };

    setTasks([newTask, ...tasks]);
    setAddModalVisible(false);
  };

  // --- MENU D'ACTION AU CLIC SUR UNE TÂCHE ---
  const openTaskActionMenu = (task: Task) => {
    setSelectedTask(task);
    setIsRescheduling(false);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setRescheduleDate(tomorrow);
  };

  const closeTaskActionMenu = () => {
    setSelectedTask(null);
    setIsRescheduling(false);
  };

  // Action 1 : Tâche faite -> Enregistre dans l'historique avec la date du jour et efface de la liste
  const handleCompleteTask = () => {
    if (!selectedTask) return;
    const nowISO = dateToLocalISO(new Date());
    const completedEntry: CompletedTask = {
      id: `${selectedTask.id}_${Date.now()}`,
      title: selectedTask.title,
      completedDate: formatISOToFrench(nowISO),
      completedAt: Date.now(),
      isFormation: selectedTask.isFormation,
    };
    setCompletedTasks((prev) => [completedEntry, ...prev]);
    setTasks((prev) => prev.filter((t) => t.id !== selectedTask.id));
    closeTaskActionMenu();
  };

  // Action 2 : Tâche annulée -> Efface directement sans ajouter à l'historique
  const handleCancelTask = () => {
    if (!selectedTask) return;
    setTasks((prev) => prev.filter((t) => t.id !== selectedTask.id));
    closeTaskActionMenu();
  };

  // Action 3 : Confirmer le report vers la date sélectionnée sur le calendrier
  const onRescheduleDateChange = (_event: DateTimePickerEvent, date?: Date) => {
    if (date) {
      setRescheduleDate(date);
    }
  };

  const handleConfirmReschedule = () => {
    if (!selectedTask) return;
    const newISO = dateToLocalISO(rescheduleDate);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === selectedTask.id
          ? {
              ...t,
              scheduleChoice: newISO === todayISO ? 'today' : 'date',
              isoDate: newISO,
            }
          : t
      )
    );
    closeTaskActionMenu();
  };

  // Supprimer une entrée de l'historique ou tout vider
  const handleDeleteCompletedItem = (id: string) => {
    setCompletedTasks((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCompletedHistory = () => {
    setCompletedTasks([]);
  };

  const exportCompletedTasksPdf = async () => {
    if (Platform.OS !== 'web') return;

    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Taches faites', 14, 18);

    autoTable(doc, {
      startY: 24,
      head: [['Titre de la tâche', 'Catégorie', 'Date']],
      body: completedTasks.map((task) => [
        task.title,
        task.isFormation ? 'Formation' : 'Tâche générale',
        task.completedDate,
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [52, 199, 89] },
      alternateRowStyles: { fillColor: [245, 245, 247] },
    });

    doc.save('taches-faites.pdf');
    setPdfModalVisible(false);
  };

  const exportPendingTasksPdf = async () => {
    if (Platform.OS !== 'web') return;

    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Taches non faites', 14, 18);

    autoTable(doc, {
      startY: 24,
      head: [['Titre de la tâche', 'Catégorie', 'Date prévue']],
      body: regularTasks.map((task) => [
        task.title,
        task.isFormation ? 'Formation' : 'Tâche générale',
        task.isoDate ? formatISOToFrench(task.isoDate) : 'Pas de date précise',
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [255, 149, 0] },
      alternateRowStyles: { fillColor: [245, 245, 247] },
    });

    doc.save('taches-non-faites.pdf');
    setPdfModalVisible(false);
  };

  // --- FILTRAGE DES 4 LISTES ---
  const regularTasks = tasks.filter((t) => !t.isFormation);
  const todayTasks = regularTasks.filter((t) => t.isoDate === todayISO);
  const allTasks = regularTasks;
  const pendingTasks = regularTasks;
  const formationTasks = tasks.filter((t) => t.isFormation === true);

  const displayedTasks =
    activeTab === 'today'
      ? todayTasks
      : activeTab === 'all'
      ? allTasks
      : activeTab === 'pending'
      ? pendingTasks
      : formationTasks;

  const sectionTitleMap: Record<FilterTab, string> = {
    today: "Tâches d'aujourd'hui",
    all: 'Toutes les tâches',
    pending: 'Tâches non faites',
    formation: 'Formation',
  };

  const sectionColorMap: Record<FilterTab, string> = {
    today: '#007AFF',
    all: '#1C1C1E',
    pending: '#FF9500',
    formation: '#AF52DE',
  };

  const isTaskOverdue = (task: Task): boolean => {
    return !task.isFormation && task.isoDate !== null && task.isoDate < todayISO;
  };

  const getTaskDateLabel = (task: Task): string => {
    if (task.isFormation) return 'Formation • Sans date précise';
    if (task.isoDate === todayISO) return "Aujourd'hui";
    if (task.isoDate !== null && task.isoDate < todayISO) {
      return `Non faite (${formatISOToFrench(task.isoDate)})`;
    }
    if (task.isoDate !== null) {
      return `Le ${formatISOToFrench(task.isoDate)}`;
    }
    return 'Pas de date précise';
  };

  const todayDateFormatted = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.container}>
        {/* En-tête + actions PDF et tâches faites */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.pdfIconBtn}
              onPress={() => setPdfModalVisible(true)}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="document-text-outline" size={20} color="#FF3B30" />
            </TouchableOpacity>

            <View>
              <Text style={styles.dateSubtitle}>{todayDateFormatted}</Text>
              <Text style={styles.mainTitle}>Mes Tâches</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.historyIconBtn}
            onPress={() => setHistoryModalVisible(true)}
            activeOpacity={0.75}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="checkmark-done" size={22} color="#34C759" />
            {completedTasks.length > 0 && (
              <View style={styles.historyBadge}>
                <Text style={styles.historyBadgeText}>
                  {completedTasks.length}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* LES 4 ICÔNES DE NAVIGATION (GRILLE 2x2) */}
        <View style={styles.cardsGrid}>
          {/* Ligne 1 */}
          <View style={styles.cardsRow}>
            {/* Icône 1 : Aujourd'hui */}
            <TouchableOpacity
              style={[
                styles.navCard,
                activeTab === 'today' && styles.navCardActiveToday,
              ]}
              onPress={() => setActiveTab('today')}
              activeOpacity={0.8}
            >
              <View style={styles.navCardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor:
                        activeTab === 'today' ? '#FFFFFF' : '#007AFF',
                    },
                  ]}
                >
                  <Ionicons
                    name="today"
                    size={18}
                    color={activeTab === 'today' ? '#007AFF' : '#FFFFFF'}
                  />
                </View>
                <Text
                  style={[
                    styles.navCardCount,
                    activeTab === 'today' && styles.textWhite,
                  ]}
                >
                  {todayTasks.length}
                </Text>
              </View>
              <Text
                style={[
                  styles.navCardLabel,
                  activeTab === 'today' && styles.textWhite,
                ]}
              >
                Aujourd'hui
              </Text>
            </TouchableOpacity>

            {/* Icône 2 : Toutes les tâches */}
            <TouchableOpacity
              style={[
                styles.navCard,
                activeTab === 'all' && styles.navCardActiveAll,
              ]}
              onPress={() => setActiveTab('all')}
              activeOpacity={0.8}
            >
              <View style={styles.navCardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor:
                        activeTab === 'all' ? '#FFFFFF' : '#1C1C1E',
                    },
                  ]}
                >
                  <Ionicons
                    name="layers"
                    size={18}
                    color={activeTab === 'all' ? '#1C1C1E' : '#FFFFFF'}
                  />
                </View>
                <Text
                  style={[
                    styles.navCardCount,
                    activeTab === 'all' && styles.textWhite,
                  ]}
                >
                  {allTasks.length}
                </Text>
              </View>
              <Text
                style={[
                  styles.navCardLabel,
                  activeTab === 'all' && styles.textWhite,
                ]}
              >
                Toutes
              </Text>
            </TouchableOpacity>
          </View>

          {/* Ligne 2 */}
          <View style={styles.cardsRow}>
            {/* Icône 3 : Tâches non faites */}
            <TouchableOpacity
              style={[
                styles.navCard,
                activeTab === 'pending' && styles.navCardActivePending,
              ]}
              onPress={() => setActiveTab('pending')}
              activeOpacity={0.8}
            >
              <View style={styles.navCardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor:
                        activeTab === 'pending' ? '#FFFFFF' : '#FF9500',
                    },
                  ]}
                >
                  <Ionicons
                    name="time"
                    size={18}
                    color={activeTab === 'pending' ? '#FF9500' : '#FFFFFF'}
                  />
                </View>
                <Text
                  style={[
                    styles.navCardCount,
                    activeTab === 'pending' && styles.textWhite,
                  ]}
                >
                  {pendingTasks.length}
                </Text>
              </View>
              <Text
                style={[
                  styles.navCardLabel,
                  activeTab === 'pending' && styles.textWhite,
                ]}
              >
                Non faites
              </Text>
            </TouchableOpacity>

            {/* Icône 4 : Formation (isolée) */}
            <TouchableOpacity
              style={[
                styles.navCard,
                activeTab === 'formation' && styles.navCardActiveFormation,
              ]}
              onPress={() => setActiveTab('formation')}
              activeOpacity={0.8}
            >
              <View style={styles.navCardTop}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor:
                        activeTab === 'formation' ? '#FFFFFF' : '#AF52DE',
                    },
                  ]}
                >
                  <Ionicons
                    name="school"
                    size={18}
                    color={activeTab === 'formation' ? '#AF52DE' : '#FFFFFF'}
                  />
                </View>
                <Text
                  style={[
                    styles.navCardCount,
                    activeTab === 'formation' && styles.textWhite,
                  ]}
                >
                  {formationTasks.length}
                </Text>
              </View>
              <Text
                style={[
                  styles.navCardLabel,
                  activeTab === 'formation' && styles.textWhite,
                ]}
              >
                Formation
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Titre de la liste active */}
        <View style={styles.listHeader}>
          <Text
            style={[
              styles.listTitle,
              { color: sectionColorMap[activeTab] },
            ]}
          >
            {sectionTitleMap[activeTab]}
          </Text>
          <Text style={styles.listCount}>
            {displayedTasks.length}{' '}
            {displayedTasks.length > 1 ? 'tâches' : 'tâche'}
          </Text>
        </View>

        {/* Liste des tâches */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {displayedTasks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons
                name={
                  activeTab === 'formation'
                    ? 'school-outline'
                    : 'checkmark-done-circle-outline'
                }
                size={46}
                color="#C7C7CC"
              />
              <Text style={styles.emptyText}>
                {activeTab === 'formation'
                  ? 'Aucune tâche de formation.'
                  : 'Aucune tâche ici.'}
              </Text>
            </View>
          ) : (
            displayedTasks.map((task) => {
              const isTodayCard = activeTab === 'today';
              const overdue = isTaskOverdue(task);

              return (
                <TouchableOpacity
                  key={task.id}
                  activeOpacity={0.85}
                  onPress={() => openTaskActionMenu(task)}
                  style={[
                    styles.taskCard,
                    isTodayCard && { backgroundColor: task.color },
                    !isTodayCard &&
                      overdue && {
                        borderLeftWidth: 4,
                        borderLeftColor: '#FF3B30',
                      },
                    task.isFormation && {
                      borderLeftWidth: 4,
                      borderLeftColor: '#AF52DE',
                    },
                  ]}
                >
                  <View style={styles.checkboxBtn}>
                    <Ionicons
                      name={task.isFormation ? 'school-outline' : 'ellipse-outline'}
                      size={24}
                      color={isTodayCard ? '#FFFFFF' : task.color}
                    />
                  </View>

                  <View style={styles.taskInfo}>
                    <Text
                      style={[
                        styles.taskTitle,
                        isTodayCard && { color: '#FFFFFF' },
                      ]}
                    >
                      {task.title}
                    </Text>

                    <View style={styles.dueBadge}>
                      <Ionicons
                        name={
                          task.isFormation
                            ? 'infinite-outline'
                            : overdue
                            ? 'alert-circle'
                            : task.isoDate === null
                            ? 'infinite-outline'
                            : 'calendar-outline'
                        }
                        size={13}
                        color={
                          isTodayCard
                            ? 'rgba(255,255,255,0.9)'
                            : task.isFormation
                            ? '#AF52DE'
                            : overdue
                            ? '#FF3B30'
                            : '#8E8E93'
                        }
                      />
                      <Text
                        style={[
                          styles.dueText,
                          isTodayCard && { color: 'rgba(255,255,255,0.9)' },
                          task.isFormation && { color: '#AF52DE' },
                          !isTodayCard &&
                            overdue && { color: '#FF3B30', fontWeight: '700' },
                        ]}
                      >
                        {getTaskDateLabel(task)}
                      </Text>
                    </View>
                  </View>

                  <Ionicons
                    name="ellipsis-horizontal"
                    size={20}
                    color={isTodayCard ? 'rgba(255,255,255,0.85)' : '#C7C7CC'}
                  />
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>

        {/* BOUTON D'AJOUT SUR L'ÉCRAN D'ACCUEIL */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[
              styles.floatingAddBtn,
              activeTab === 'formation' && {
                backgroundColor: '#AF52DE',
                shadowColor: '#AF52DE',
              },
            ]}
            onPress={openAddModal}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle" size={24} color="#FFFFFF" />
            <Text style={styles.floatingAddText}>
              {activeTab === 'formation'
                ? 'Ajouter une tâche (Formation)'
                : 'Ajouter une tâche'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ========================================================= */}
      {/* MODAL 1 : AJOUTER UNE TÂCHE (NORMALE OU FORMATION)        */}
      {/* ========================================================= */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setAddModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setAddModalVisible(false)}>
                <Text style={styles.modalCancel}>Annuler</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>
                {isAddingFormation ? 'Nouvelle formation' : 'Nouvelle tâche'}
              </Text>
              <TouchableOpacity
                onPress={handleCreateTask}
                disabled={!taskTitle.trim()}
              >
                <Text
                  style={[
                    styles.modalSave,
                    isAddingFormation && { color: '#AF52DE' },
                    !taskTitle.trim() && styles.modalSaveDisabled,
                  ]}
                >
                  Ajouter
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* 1. Nom de la tâche */}
              <Text style={styles.fieldLabel}>
                {isAddingFormation ? 'Sujet / Tâche de formation' : 'Nom de la tâche'}
              </Text>
              <TextInput
                style={styles.modalInput}
                placeholder={
                  isAddingFormation
                    ? 'Ex: Réviser un cours, Regarder un webinaire...'
                    : 'Que devez-vous faire ?'
                }
                placeholderTextColor="#8E8E93"
                value={taskTitle}
                onChangeText={setTaskTitle}
                autoFocus
              />

              {/* Si Formation : pas de date demandée */}
              {isAddingFormation ? (
                <View style={styles.formationInfoBox}>
                  <Ionicons name="school" size={18} color="#AF52DE" />
                  <Text style={styles.formationInfoText}>
                    Cette tâche sera enregistrée sans date précise et uniquement
                    visible dans l'icône Formation.
                  </Text>
                </View>
              ) : (
                <>
                  {/* 2. Quand doit-elle être exécutée ? */}
                  <Text style={styles.fieldLabel}>
                    Quand doit-elle être exécutée ?
                  </Text>
                  <View style={styles.scheduleOptions}>
                    <TouchableOpacity
                      style={[
                        styles.scheduleOptionRow,
                        scheduleChoice === 'today' && styles.scheduleOptionActive,
                      ]}
                      onPress={() => setScheduleChoice('today')}
                    >
                      <Ionicons
                        name="today"
                        size={20}
                        color={scheduleChoice === 'today' ? '#FFFFFF' : '#007AFF'}
                      />
                      <Text
                        style={[
                          styles.scheduleOptionText,
                          scheduleChoice === 'today' && styles.textWhite,
                        ]}
                      >
                        Aujourd'hui
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.scheduleOptionRow,
                        scheduleChoice === 'date' && styles.scheduleOptionActive,
                      ]}
                      onPress={() => setScheduleChoice('date')}
                    >
                      <Ionicons
                        name="calendar"
                        size={20}
                        color={scheduleChoice === 'date' ? '#FFFFFF' : '#34C759'}
                      />
                      <Text
                        style={[
                          styles.scheduleOptionText,
                          scheduleChoice === 'date' && styles.textWhite,
                        ]}
                      >
                        Choisir une date sur le calendrier
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.scheduleOptionRow,
                        scheduleChoice === 'none' && styles.scheduleOptionActive,
                      ]}
                      onPress={() => setScheduleChoice('none')}
                    >
                      <Ionicons
                        name="infinite"
                        size={20}
                        color={scheduleChoice === 'none' ? '#FFFFFF' : '#5856D6'}
                      />
                      <Text
                        style={[
                          styles.scheduleOptionText,
                          scheduleChoice === 'none' && styles.textWhite,
                        ]}
                      >
                        Pas de date précise
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* CALENDRIER VISUEL EN MODE CLAIR FORCÉ */}
                  {scheduleChoice === 'date' && (
                    <View style={styles.calendarContainer}>
                      <Text style={styles.calendarSelectedBadge}>
                        Date choisie :{' '}
                        {formatISOToFrench(dateToLocalISO(selectedDate))}
                      </Text>
                      {Platform.OS === 'web' ? (
                        React.createElement('input', {
                          type: 'date',
                          value: dateToLocalISO(selectedDate),
                          onChange: (event: any) => {
                            if (event.target.value) {
                              setSelectedDate(
                                new Date(`${event.target.value}T12:00:00`)
                              );
                            }
                          },
                          style: {
                            fontSize: 16,
                            padding: 12,
                            borderRadius: 10,
                            border: '1px solid #D1D1D6',
                            width: '90%',
                            backgroundColor: '#F2F2F7',
                            color: '#1C1C1E',
                          },
                        })
                      ) : (
                        <DateTimePicker
                          value={selectedDate}
                          mode="date"
                          display="inline"
                          locale="fr-FR"
                          themeVariant="light"
                          accentColor="#007AFF"
                          onChange={onAddDateChange}
                          style={styles.nativeCalendar}
                        />
                      )}
                    </View>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL 2 : MENU AU CLIC SUR UNE TÂCHE                      */}
      {/* ========================================================= */}
      <Modal
        visible={selectedTask !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={closeTaskActionMenu}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={closeTaskActionMenu}>
                <Text style={styles.modalCancel}>Fermer</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle} numberOfLines={1}>
                Action sur la tâche
              </Text>
              <View style={{ width: 50 }} />
            </View>

            {/* Rappel du nom de la tâche cliquée */}
            {selectedTask && (
              <View style={styles.selectedTaskBanner}>
                <Text style={styles.selectedTaskBannerTitle}>
                  {selectedTask.title}
                </Text>
                <Text style={styles.selectedTaskBannerSub}>
                  {getTaskDateLabel(selectedTask)}
                </Text>
              </View>
            )}

            {!isRescheduling ? (
              <View style={styles.actionMenuGroup}>
                {/* 1. Tâche faite */}
                <TouchableOpacity
                  style={styles.menuActionBtn}
                  onPress={handleCompleteTask}
                >
                  <View
                    style={[styles.menuActionIcon, { backgroundColor: '#34C759' }]}
                  >
                    <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  </View>
                  <View style={styles.menuActionTextCol}>
                    <Text style={styles.menuActionTitle}>Tâche faite</Text>
                    <Text style={styles.menuActionDesc}>
                      Enregistrer dans l'historique des tâches faites
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* 2. Tâche annulée */}
                <TouchableOpacity
                  style={styles.menuActionBtn}
                  onPress={handleCancelTask}
                >
                  <View
                    style={[styles.menuActionIcon, { backgroundColor: '#FF3B30' }]}
                  >
                    <Ionicons name="close" size={20} color="#FFFFFF" />
                  </View>
                  <View style={styles.menuActionTextCol}>
                    <Text style={[styles.menuActionTitle, { color: '#FF3B30' }]}>
                      Tâche annulée
                    </Text>
                    <Text style={styles.menuActionDesc}>
                      Annuler et supprimer définitivement
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* 3. Tâche reportée (uniquement pour les tâches hors Formation) */}
                {!selectedTask?.isFormation && (
                  <TouchableOpacity
                    style={styles.menuActionBtn}
                    onPress={() => setIsRescheduling(true)}
                  >
                    <View
                      style={[
                        styles.menuActionIcon,
                        { backgroundColor: '#FF9500' },
                      ]}
                    >
                      <Ionicons name="calendar" size={20} color="#FFFFFF" />
                    </View>
                    <View style={styles.menuActionTextCol}>
                      <Text style={styles.menuActionTitle}>Tâche reportée</Text>
                      <Text style={styles.menuActionDesc}>
                        Choisir une nouvelle date sur le calendrier
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              /* CALENDRIER POUR CHOISIR LA NOUVELLE DATE DE REPORT */
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.fieldLabel}>
                  À quelle date est-elle reportée ?
                </Text>
                <View style={styles.calendarContainer}>
                  <Text style={styles.calendarSelectedBadge}>
                    Nouvelle date :{' '}
                    {formatISOToFrench(dateToLocalISO(rescheduleDate))}
                  </Text>
                  {Platform.OS === 'web' ? (
                    React.createElement('input', {
                      type: 'date',
                      value: dateToLocalISO(rescheduleDate),
                      onChange: (e: any) => {
                        if (e.target.value) {
                          setRescheduleDate(new Date(e.target.value + 'T12:00:00'));
                        }
                      },
                      style: {
                        fontSize: 16,
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid #D1D1D6',
                        width: '90%',
                        backgroundColor: '#F2F2F7',
                        color: '#1C1C1E',
                      },
                    })
                  ) : (
                    <DateTimePicker
                      value={rescheduleDate}
                      mode="date"
                      display="inline"
                      locale="fr-FR"
                      themeVariant="light"
                      accentColor="#FF9500"
                      onChange={onRescheduleDateChange}
                      style={styles.nativeCalendar}
                    />
                  )}
                </View>

                <View style={styles.rescheduleFooter}>
                  <TouchableOpacity
                    style={styles.backBtn}
                    onPress={() => setIsRescheduling(false)}
                  >
                    <Text style={styles.backBtnText}>Retour</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.confirmRescheduleBtn}
                    onPress={handleConfirmReschedule}
                  >
                    <Text style={styles.confirmRescheduleText}>
                      Confirmer le report
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL 3 : EXPORT PDF                                       */}
      {/* ========================================================= */}
      <Modal
        visible={pdfModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setPdfModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '42%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setPdfModalVisible(false)}>
                <Text style={styles.modalCancel}>Fermer</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Exporter en PDF</Text>
              <View style={{ width: 50 }} />
            </View>

            <TouchableOpacity
              style={styles.pdfOption}
              onPress={exportCompletedTasksPdf}
              activeOpacity={0.75}
            >
              <View style={[styles.pdfOptionIcon, { backgroundColor: '#34C759' }]}>
                <Ionicons name="checkmark-done" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.pdfOptionText}>
                <Text style={styles.pdfOptionTitle}>Tâches faites</Text>
                <Text style={styles.pdfOptionDescription}>Exporter les tâches faites (PDF)</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#C7C7CC" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pdfOption}
              onPress={exportPendingTasksPdf}
              activeOpacity={0.75}
            >
              <View style={[styles.pdfOptionIcon, { backgroundColor: '#FF9500' }]}>
                <Ionicons name="time-outline" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.pdfOptionText}>
                <Text style={styles.pdfOptionTitle}>Tâches non faites</Text>
                <Text style={styles.pdfOptionDescription}>Exporter les tâches non faites (PDF)</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#C7C7CC" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL 4 : HISTORIQUE DES TÂCHES FAITES                    */}
      {/* ========================================================= */}
      <Modal
        visible={historyModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setHistoryModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { minHeight: '55%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setHistoryModalVisible(false)}>
                <Text style={styles.modalCancel}>Fermer</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Tâches faites</Text>
              {completedTasks.length > 0 ? (
                <TouchableOpacity onPress={handleClearCompletedHistory}>
                  <Text style={styles.clearHistoryText}>Vider</Text>
                </TouchableOpacity>
              ) : (
                <View style={{ width: 45 }} />
              )}
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {completedTasks.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons
                    name="checkmark-done-circle-outline"
                    size={48}
                    color="#C7C7CC"
                  />
                  <Text style={styles.emptyText}>
                    Aucune tâche faite pour le moment.
                  </Text>
                </View>
              ) : (
                completedTasks.map((item) => (
                  <View key={item.id} style={styles.completedCard}>
                    <View style={styles.completedIconCircle}>
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    </View>

                    <View style={styles.taskInfo}>
                      <Text style={styles.completedTitle}>{item.title}</Text>
                      <View style={styles.dueBadge}>
                        <Ionicons
                          name="calendar-outline"
                          size={12}
                          color="#34C759"
                        />
                        <Text style={styles.completedDateText}>
                          Faite le {item.completedDate}
                          {item.isFormation ? ' • Formation' : ''}
                        </Text>
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={() => handleDeleteCompletedItem(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color="#C7C7CC"
                      />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 14,
  },
  dateSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8E8E93',
    textTransform: 'capitalize',
    marginBottom: 2,
  },
  mainTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: '#000000',
    letterSpacing: -0.5,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pdfIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  pdfOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  pdfOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pdfOptionText: {
    flex: 1,
  },
  pdfOptionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1C1E',
  },
  pdfOptionDescription: {
    fontSize: 13,
    color: '#8E8E93',
    marginTop: 2,
  },
  historyIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  historyBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#34C759',
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  cardsGrid: {
    gap: 10,
    marginBottom: 20,
  },
  cardsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  navCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  navCardActiveToday: {
    backgroundColor: '#007AFF',
  },
  navCardActiveAll: {
    backgroundColor: '#1C1C1E',
  },
  navCardActivePending: {
    backgroundColor: '#FF9500',
  },
  navCardActiveFormation: {
    backgroundColor: '#AF52DE',
  },
  navCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navCardCount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1C1C1E',
  },
  navCardLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3A3A3C',
  },
  textWhite: {
    color: '#FFFFFF',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  listTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  listCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8E8E93',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 90,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyText: {
    fontSize: 15,
    color: '#8E8E93',
    fontWeight: '500',
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  checkboxBtn: {
    marginRight: 12,
  },
  taskInfo: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 16,
    color: '#1C1C1E',
    fontWeight: '700',
    marginBottom: 3,
  },
  dueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dueText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8E8E93',
  },
  bottomBar: {
    paddingVertical: 12,
    backgroundColor: 'transparent',
  },
  floatingAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#007AFF',
    paddingVertical: 15,
    borderRadius: 16,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  floatingAddText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#F2F2F7',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalCancel: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '500',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1C1C1E',
  },
  modalSave: {
    fontSize: 16,
    fontWeight: '700',
    color: '#007AFF',
  },
  modalSaveDisabled: {
    color: '#C7C7CC',
  },
  clearHistoryText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FF3B30',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6E6E73',
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 6,
  },
  modalInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
    color: '#1C1C1E',
    marginBottom: 14,
  },
  formationInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F5E6FF',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
  },
  formationInfoText: {
    flex: 1,
    fontSize: 13,
    color: '#6B21A8',
    fontWeight: '500',
  },
  scheduleOptions: {
    gap: 8,
    marginBottom: 12,
  },
  scheduleOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  scheduleOptionActive: {
    backgroundColor: '#007AFF',
  },
  scheduleOptionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  calendarContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginTop: 4,
    marginBottom: 12,
    alignItems: 'center',
  },
  calendarSelectedBadge: {
    fontSize: 14,
    fontWeight: '700',
    color: '#007AFF',
    marginBottom: 6,
  },
  nativeCalendar: {
    width: '100%',
  },
  selectedTaskBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  selectedTaskBannerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 4,
  },
  selectedTaskBannerSub: {
    fontSize: 13,
    color: '#8E8E93',
    fontWeight: '500',
  },
  actionMenuGroup: {
    gap: 10,
  },
  menuActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 14,
    gap: 12,
  },
  menuActionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuActionTextCol: {
    flex: 1,
  },
  menuActionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 2,
  },
  menuActionDesc: {
    fontSize: 12,
    color: '#8E8E93',
  },
  rescheduleFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  backBtn: {
    flex: 1,
    backgroundColor: '#E5E5EA',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  backBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1C1E',
  },
  confirmRescheduleBtn: {
    flex: 2,
    backgroundColor: '#FF9500',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  confirmRescheduleText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  completedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 10,
    gap: 12,
  },
  completedIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 2,
  },
  completedDateText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#34C759',
  },
});