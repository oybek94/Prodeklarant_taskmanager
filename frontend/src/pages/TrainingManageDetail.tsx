import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import apiClient from '../lib/api';
import RichTextEditor from '../components/RichTextEditor';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { confirmAction } from '../lib/confirmAction';
import { ModalOverlay } from '../components/common/ModalOverlay';

interface Material {
  id: number;
  title: string;
  content?: string;
  type: 'TEXT' | 'AUDIO' | 'VIDEO' | 'IMAGE';
  fileUrl?: string;
  orderIndex: number;
  durationMin?: number;
}

interface Step {
  id: number;
  title: string;
  description?: string;
  orderIndex: number;
  materials: Material[];
}

interface Stage {
  id: number;
  title: string;
  description?: string;
  orderIndex: number;
  steps: Step[];
}

interface Exam {
  id: number;
  title: string;
  description?: string;
  passingScore: number;
  timeLimitMin?: number;
  active: boolean;
  _count: {
    questions: number;
  };
}

interface Training {
  id: number;
  title: string;
  description?: string;
  stages: Stage[];
  materials: Material[]; // Eski materiallar (backward compatibility)
  exams: Exam[];
}

export default function TrainingManageDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [training, setTraining] = useState<Training | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'stages' | 'materials' | 'exams'>('stages');
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [showStageModal, setShowStageModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [selectedStage, setSelectedStage] = useState<Stage | null>(null);
  const [selectedStep, setSelectedStep] = useState<{ stageId: number; step: Step | null } | null>(null);
  const [materialForm, setMaterialForm] = useState({
    title: '',
    content: '',
    type: 'TEXT' as 'TEXT' | 'AUDIO' | 'VIDEO' | 'IMAGE',
    fileUrl: '',
    orderIndex: 0,
    durationMin: undefined as number | undefined,
  });
  const [uploadingFile, setUploadingFile] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [examForm, setExamForm] = useState({
    title: '',
    description: '',
    passingScore: 70,
    timeLimitMin: undefined as number | undefined,
  });
  const [stageForm, setStageForm] = useState({
    title: '',
    description: '',
    orderIndex: 0,
  });
  const [stepForm, setStepForm] = useState({
    title: '',
    description: '',
    orderIndex: 0,
  });

  useEffect(() => {
    if (id) {
      fetchTraining();
    }
  }, [id]);

  const fetchTraining = async () => {
    try {
      const response = await apiClient.get(`/training/${id}`);
      setTraining(response.data);
    } catch (error) {
      console.error('Error fetching training:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddMaterial = () => {
    setSelectedMaterial(null);
    setMaterialForm({
      title: '',
      content: '',
      type: 'TEXT',
      fileUrl: '',
      orderIndex: training?.materials.length || 0,
      durationMin: undefined,
    });
    setSelectedFile(null);
    setShowMaterialModal(true);
  };

  const handleEditMaterial = (material: Material) => {
    setSelectedMaterial(material);
    setMaterialForm({
      title: material.title,
      content: material.content || '',
      type: material.type,
      fileUrl: material.fileUrl || '',
      orderIndex: material.orderIndex,
      durationMin: material.durationMin,
    });
    setSelectedFile(null);
    setShowMaterialModal(true);
  };

  const handleFileUpload = async (file: File, type: 'IMAGE' | 'VIDEO' | 'AUDIO') => {
    setUploadingFile(true);
    try {
      const formData = new FormData();
      const fieldName = type === 'IMAGE' ? 'image' : type === 'VIDEO' ? 'video' : 'audio';
      formData.append(fieldName, file);

      const endpoint = type === 'IMAGE' ? '/upload/image' : type === 'VIDEO' ? '/upload/video' : '/upload/audio';
      const response = await apiClient.post(endpoint, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 0, // katta video 60 soniyada uzilib qolmasin
      });

      // Backend'dan kelgan fileUrl'ni olish
      const fileUrl = response.data.fileUrl;

      // Backend'dan kelgan fileUrl allaqachon to'liq yoki relative bo'lishi mumkin
      // Relative bo'lsa, server base URL'ni qo'shamiz
      let fullUrl = fileUrl;
      if (!fileUrl.startsWith('http')) {
        // API base URL'dan server base URL'ni olish (/api ni olib tashlash)
        const apiBaseUrl = apiClient.defaults.baseURL || (import.meta.env.PROD ? '/api' : 'http://localhost:3001/api');
        const serverBaseUrl = apiBaseUrl.replace('/api', '') || (import.meta.env.PROD ? '' : 'http://localhost:3001');
        fullUrl = `${serverBaseUrl}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
      }

      setMaterialForm({ ...materialForm, fileUrl: fullUrl });
      setSelectedFile(null);
      return fullUrl;
    } catch (error: any) {
      console.error('Error uploading file:', error);
      toast.error(apiErrorMessage(error, 'Fayl yuklanmadi'));
      throw error;
    } finally {
      setUploadingFile(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);

    // Avtomatik yuklash
    if (materialForm.type === 'IMAGE' || materialForm.type === 'VIDEO' || materialForm.type === 'AUDIO') {
      try {
        await handleFileUpload(file, materialForm.type);
      } catch (error) {
        setSelectedFile(null);
      }
    }
  };

  const handleSubmitMaterial = async (e: React.FormEvent) => {
    e.preventDefault();

    // Agar file tanlangan va yuklanmagan bo'lsa, avval yuklash
    if (selectedFile && (materialForm.type === 'IMAGE' || materialForm.type === 'VIDEO' || materialForm.type === 'AUDIO')) {
      try {
        await handleFileUpload(selectedFile, materialForm.type);
      } catch (error) {
        return; // Xatolik bo'lsa, to'xtatish
      }
    }

    try {
      if (selectedMaterial) {
        await apiClient.put(
          `/training/${id}/materials/${selectedMaterial.id}`,
          materialForm
        );
      } else {
        await apiClient.post(`/training/${id}/materials`, materialForm);
      }
      setShowMaterialModal(false);
      setSelectedMaterial(null);
      setSelectedFile(null);
      fetchTraining();
    } catch (error: any) {
      console.error('Error submitting material:', error);
      toast.error(apiErrorMessage(error, 'Material saqlanmadi'));
    }
  };

  const handleDeleteMaterial = async (materialId: number) => {
    if (!(await confirmAction({ title: "Material o'chirilsinmi?", message: "Uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;

    try {
      await apiClient.delete(`/training/${id}/materials/${materialId}`);
      fetchTraining();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Material o'chirilmadi"));
    }
  };

  const handleAddExam = () => {
    setSelectedExam(null);
    setExamForm({
      title: '',
      description: '',
      passingScore: 70,
      timeLimitMin: undefined,
    });
    setShowExamModal(true);
  };

  const handleEditExam = (exam: Exam) => {
    setSelectedExam(exam);
    setExamForm({
      title: exam.title,
      description: exam.description || '',
      passingScore: exam.passingScore,
      timeLimitMin: exam.timeLimitMin,
    });
    setShowExamModal(true);
  };

  const handleSubmitExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (selectedExam) {
        await apiClient.put(`/exams/${selectedExam.id}`, examForm);
      } else {
        await apiClient.post('/exams', {
          ...examForm,
          trainingId: parseInt(id!),
        });
      }
      setShowExamModal(false);
      setSelectedExam(null);
      fetchTraining();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Imtihon saqlanmadi"));
    }
  };

  const handleManageExamQuestions = (examId: number) => {
    navigate(`/exam/${examId}/manage`);
  };

  // Stages handlers
  const handleAddStage = () => {
    setSelectedStage(null);
    setStageForm({
      title: '',
      description: '',
      orderIndex: training?.stages.length || 0,
    });
    setShowStageModal(true);
  };

  const handleSubmitStage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post(`/training/${id}/stages`, stageForm);
      setShowStageModal(false);
      setSelectedStage(null);
      fetchTraining();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Bosqich saqlanmadi"));
    }
  };

  const handleDeleteStage = async (stageId: number) => {
    if (!(await confirmAction({ title: "Bosqich o'chirilsinmi?", message: "Undagi barcha qadamlar va materiallar ham o'chadi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/training/${id}/stages/${stageId}`);
      fetchTraining();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Bosqich o'chirilmadi"));
    }
  };

  // Steps handlers
  const handleAddStep = (stageId: number) => {
    const stage = training?.stages.find(s => s.id === stageId);
    setSelectedStep({ stageId, step: null });
    setStepForm({
      title: '',
      description: '',
      orderIndex: stage?.steps.length || 0,
    });
    setShowStepModal(true);
  };

  const handleEditStep = (stageId: number, step: Step) => {
    setSelectedStep({ stageId, step });
    setStepForm({
      title: step.title,
      description: step.description || '',
      orderIndex: step.orderIndex,
    });
    setShowStepModal(true);
  };

  const handleSubmitStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStep) return;
    try {
      if (selectedStep.step) {
        await apiClient.put(
          `/training/${id}/stages/${selectedStep.stageId}/steps/${selectedStep.step.id}`,
          stepForm
        );
      } else {
        await apiClient.post(`/training/${id}/stages/${selectedStep.stageId}/steps`, stepForm);
      }
      setShowStepModal(false);
      setSelectedStep(null);
      fetchTraining();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Qadam saqlanmadi"));
    }
  };

  const handleDeleteStep = async (stageId: number, stepId: number) => {
    if (!(await confirmAction({ title: "Qadam o'chirilsinmi?", message: "Undagi barcha materiallar ham o'chadi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/training/${id}/stages/${stageId}/steps/${stepId}`);
      fetchTraining();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Qadam o'chirilmadi"));
    }
  };


  // Material handlers for steps
  const [materialContext, setMaterialContext] = useState<{ stageId?: number; stepId?: number } | null>(null);

  const handleAddMaterialToStep = (stageId: number, stepId: number) => {
    const step = training?.stages.find(s => s.id === stageId)?.steps.find(st => st.id === stepId);
    setSelectedMaterial(null);
    setMaterialContext({ stageId, stepId });
    setMaterialForm({
      title: '',
      content: '',
      type: 'TEXT',
      fileUrl: '',
      orderIndex: step?.materials.length || 0,
      durationMin: undefined,
    });
    setShowMaterialModal(true);
  };

  const handleSubmitMaterialForStep = async (e: React.FormEvent) => {
    e.preventDefault();

    if (materialContext?.stageId && materialContext?.stepId) {
      // Submit to step
      try {
        // Validation: IMAGE, AUDIO, VIDEO uchun fileUrl required
        if ((materialForm.type === 'IMAGE' || materialForm.type === 'AUDIO' || materialForm.type === 'VIDEO') && !materialForm.fileUrl) {
          toast.error('Fayl URL kiritilishi shart');
          return;
        }

        // Agar file tanlangan va yuklanmagan bo'lsa, avval yuklash
        if (selectedFile && (materialForm.type === 'IMAGE' || materialForm.type === 'VIDEO' || materialForm.type === 'AUDIO')) {
          try {
            await handleFileUpload(selectedFile, materialForm.type);
          } catch (error) {
            return; // Xatolik bo'lsa, to'xtatish
          }
        }

        const payload: any = { ...materialForm };
        // TEXT type uchun fileUrl ni o'chirish
        if (materialForm.type === 'TEXT') {
          delete payload.fileUrl;
        }
        // IMAGE type uchun durationMin ni o'chirish
        if (materialForm.type === 'IMAGE') {
          delete payload.durationMin;
        }

        console.log('Submitting material payload:', payload);

        if (selectedMaterial) {
          await apiClient.put(
            `/training/${id}/materials/${selectedMaterial.id}`,
            payload
          );
        } else {
          await apiClient.post(
            `/training/${id}/stages/${materialContext.stageId}/steps/${materialContext.stepId}/materials`,
            payload
          );
        }
        setShowMaterialModal(false);
        setSelectedMaterial(null);
        setMaterialContext(null);
        setSelectedFile(null);
        fetchTraining();
      } catch (error: any) {
        console.error('Error submitting material:', error);
        toast.error(apiErrorMessage(error, 'Material saqlanmadi'));
      }
    } else {
      // Old material submission (backward compatibility)
      handleSubmitMaterial(e);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Yuklanmoqda...</div>
      </div>
    );
  }

  if (!training) {
    return (
      <div className="p-6">
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-500">O'qitish topilmadi</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <button
          onClick={() => navigate('/training/manage')}
          className="text-blue-600 hover:text-blue-800 mb-4 inline-block"
        >
          ← Orqaga
        </button>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{training.title}</h1>
        {training.description && (
          <p className="text-gray-600 mt-2">{training.description}</p>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab('stages')}
            className={`px-4 py-2 font-medium ${activeTab === 'stages'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600'
              }`}
          >
            Bosqichlar ({training.stages?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('materials')}
            className={`px-4 py-2 font-medium ${activeTab === 'materials'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600'
              }`}
          >
            Materiallar ({training.materials.length})
          </button>
          <button
            onClick={() => setActiveTab('exams')}
            className={`px-4 py-2 font-medium ${activeTab === 'exams'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600'
              }`}
          >
            Imtihonlar ({training.exams.length})
          </button>
        </div>
      </div>

      {/* Stages Tab */}
      {activeTab === 'stages' && (
        <div>
          <div className="mb-4 flex justify-between items-center">
            <h2 className="text-lg font-semibold">Bosqichlar</h2>
            <button
              onClick={handleAddStage}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              + Bosqich qo'shish
            </button>
          </div>

          <div className="space-y-4">
            {!training.stages || training.stages.length === 0 ? (
              <div className="bg-white rounded-lg shadow p-8 text-center">
                <p className="text-gray-500">Hozircha bosqichlar mavjud emas</p>
              </div>
            ) : (
              training.stages.map((stage) => {
                // Barcha materiallarni to'plash (steps va stage materiallari)
                const allMaterials: Material[] = [];
                stage.steps.forEach(step => {
                  allMaterials.push(...step.materials);
                });

                return (
                  <div key={stage.id} className="bg-white rounded-lg shadow overflow-hidden">
                    <div
                      className="p-6 cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => navigate(`/training/${id}/stage/${stage.id}`)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <span className="text-xl">📖</span>
                            <h3 className="text-lg font-semibold"><Link to={`/training/${id}/stage/${stage.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{stage.title}</Link></h3>
                          </div>
                          {stage.description && (
                            <p className="text-sm text-gray-500 mt-1 line-clamp-2">{stage.description}</p>
                          )}
                          <p className="text-xs text-gray-400 mt-1">
                            #{stage.orderIndex} | {allMaterials.length} ta material
                          </p>
                        </div>
                        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/training/${id}/stage/${stage.id}/edit`);
                            }}
                            className="px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 text-sm"
                          >
                            Tahrirlash
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteStage(stage.id);
                            }}
                            className="px-3 py-1 bg-red-50 text-red-700 rounded hover:bg-red-100 text-sm"
                          >
                            O'chirish
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Materials Tab */}
      {activeTab === 'materials' && (
        <div>
          <div className="mb-4 flex justify-between items-center">
            <h2 className="text-lg font-semibold">Materiallar</h2>
            <button
              onClick={handleAddMaterial}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              + Material qo'shish
            </button>
          </div>

          <div className="space-y-4">
            {training.materials.length === 0 ? (
              <div className="bg-white rounded-lg shadow p-8 text-center">
                <p className="text-gray-500">Hozircha materiallar mavjud emas</p>
              </div>
            ) : (
              training.materials.map((material) => (
                <div
                  key={material.id}
                  className="bg-white rounded-lg shadow p-6 flex items-center justify-between"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-2xl">
                        {material.type === 'TEXT' && '📄'}
                        {material.type === 'AUDIO' && '🎵'}
                        {material.type === 'VIDEO' && '🎥'}
                      </span>
                      <h3 className="font-semibold">{material.title}</h3>
                      <span className="text-sm text-gray-500">
                        #{material.orderIndex}
                      </span>
                    </div>
                    {material.durationMin && (
                      <p className="text-sm text-gray-500">
                        Davomiyligi: {material.durationMin} daqiqa
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditMaterial(material)}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 text-sm"
                    >
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => handleDeleteMaterial(material.id)}
                      className="px-3 py-1 bg-red-50 text-red-700 rounded hover:bg-red-100 text-sm"
                    >
                      O'chirish
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Exams Tab */}
      {activeTab === 'exams' && (
        <div>
          <div className="mb-4 flex justify-between items-center">
            <h2 className="text-lg font-semibold">Imtihonlar</h2>
            <button
              onClick={handleAddExam}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              + Imtihon qo'shish
            </button>
          </div>

          <div className="space-y-4">
            {training.exams.length === 0 ? (
              <div className="bg-white rounded-lg shadow p-8 text-center">
                <p className="text-gray-500">Hozircha imtihonlar mavjud emas</p>
              </div>
            ) : (
              training.exams.map((exam) => (
                <div
                  key={exam.id}
                  className="bg-white rounded-lg shadow p-6"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-semibold text-lg">{exam.title}</h3>
                      {exam.description && (
                        <p className="text-gray-600 text-sm mt-1">
                          {exam.description}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-1 text-xs rounded ${exam.active
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-800'
                        }`}
                    >
                      {exam.active ? 'Faol' : 'Nofaol'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mb-4 text-sm">
                    <div>
                      <span className="text-gray-600">Savollar:</span>{' '}
                      <span className="font-medium">{exam._count.questions}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">O'tish balli:</span>{' '}
                      <span className="font-medium">{exam.passingScore}%</span>
                    </div>
                    {exam.timeLimitMin && (
                      <div>
                        <span className="text-gray-600">Vaqt:</span>{' '}
                        <span className="font-medium">{exam.timeLimitMin} daqiqa</span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleManageExamQuestions(exam.id)}
                      className="px-3 py-1 bg-blue-50 text-blue-700 rounded hover:bg-blue-100 text-sm"
                    >
                      Savollar
                    </button>
                    <button
                      onClick={() => handleEditExam(exam)}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 text-sm"
                    >
                      Tahrirlash
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Stage Modal - Full Screen Editor */}
      {showStageModal && (
        <ModalOverlay
          onClose={() => { setShowStageModal(false); setSelectedStage(null); }}
          label={selectedStage ? 'Bosqichni tahrirlash' : 'Yangi bosqich'}
          guardInput
          className="overflow-y-auto"
        >
          <div className="bg-white rounded-lg w-full max-w-7xl mx-4 my-8 min-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="border-b p-6 flex items-center justify-between">
              <h2 className="text-2xl font-bold">
                {selectedStage ? 'Bosqichni Tahrirlash' : 'Yangi Bosqich - Maqola Tahrirlash'}
              </h2>
              <button aria-label="Yopish"
                onClick={() => {
                  setShowStageModal(false);
                  setSelectedStage(null);
                }}
                className="text-gray-500 hover:text-gray-700 text-2xl"
              >
                ×
              </button>
            </div>

            {/* Editor Content */}
            <form onSubmit={handleSubmitStage} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Sarlavha */}
                <div>
                  <label htmlFor="training-manage-detail-1" className="block text-sm font-medium text-gray-700 mb-2">
                    Sarlavha * (masalan: "1. KOMPANIYA BILAN TANISHUV")
                  </label>
                  <input id="training-manage-detail-1"
                    type="text"
                    required
                    value={stageForm.title}
                    onChange={(e) =>
                      setStageForm({ ...stageForm, title: e.target.value })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg text-lg"
                    placeholder="1. KOMPANIYA BILAN TANISHUV"
                  />
                </div>

                {/* Tavsif - Rich Text Editor */}
                <div>
                  <div id="training-manage-detail-g2" className="block text-sm font-medium text-gray-700 mb-2">
                    Maqola matni
                  </div>

                  <div role="group" aria-labelledby="training-manage-detail-g2"><RichTextEditor
                    content={stageForm.description || ''}
                    onChange={(content) => setStageForm({ ...stageForm, description: content })}
                  /></div>
                </div>

                {/* Tartib raqami */}
                <div>
                  <label htmlFor="training-manage-detail-3" className="block text-sm font-medium text-gray-700 mb-2">
                    Tartib raqami
                  </label>
                  <input id="training-manage-detail-3"
                    type="number"
                    value={stageForm.orderIndex}
                    onChange={(e) =>
                      setStageForm({
                        ...stageForm,
                        orderIndex: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="border-t p-6 flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowStageModal(false);
                    setSelectedStage(null);
                  }}
                  className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* Step Modal */}
      {showStepModal && (
        <ModalOverlay
          onClose={() => { setShowStepModal(false); setSelectedStep(null); }}
          label={selectedStep?.step ? 'Qadamni tahrirlash' : 'Yangi qadam'}
          guardInput
        >
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">
              {selectedStep?.step ? 'Qadamni Tahrirlash' : 'Yangi Qadam'}
            </h2>
            <form onSubmit={handleSubmitStep}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="training-manage-detail-4" className="block text-sm font-medium text-gray-700 mb-1">
                    Sarlavha * (masalan: "1. KOMPANIYA HAQIDA QISQACHA")
                  </label>
                  <input id="training-manage-detail-4"
                    type="text"
                    required
                    value={stepForm.title}
                    onChange={(e) =>
                      setStepForm({ ...stepForm, title: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                    placeholder="1. KOMPANIYA HAQIDA QISQACHA"
                  />
                </div>
                <div>
                  <label htmlFor="training-manage-detail-5" className="block text-sm font-medium text-gray-700 mb-1">
                    Tavsif
                  </label>
                  <textarea id="training-manage-detail-5"
                    value={stepForm.description}
                    onChange={(e) =>
                      setStepForm({ ...stepForm, description: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                    rows={3}
                  />
                </div>
                <div>
                  <label htmlFor="training-manage-detail-6" className="block text-sm font-medium text-gray-700 mb-1">
                    Tartib raqami
                  </label>
                  <input id="training-manage-detail-6"
                    type="number"
                    value={stepForm.orderIndex}
                    onChange={(e) =>
                      setStepForm({
                        ...stepForm,
                        orderIndex: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>
              <div className="flex gap-2 mt-6">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  Saqlash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowStepModal(false);
                    setSelectedStep(null);
                  }}
                  className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                >
                  Bekor qilish
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* Material Modal */}
      {showMaterialModal && (
        <ModalOverlay
          onClose={() => { setShowMaterialModal(false); setSelectedMaterial(null); setMaterialContext(null); }}
          label={selectedMaterial ? 'Materialni tahrirlash' : 'Yangi material'}
          guardInput
        >
          <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold mb-4">
              {selectedMaterial ? 'Materialni Tahrirlash' : 'Yangi Material'}
            </h2>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (materialContext?.stageId && materialContext?.stepId) {
                handleSubmitMaterialForStep(e);
              } else {
                handleSubmitMaterial(e);
              }
            }}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="training-manage-detail-7" className="block text-sm font-medium text-gray-700 mb-1">
                    Sarlavha *
                  </label>
                  <input id="training-manage-detail-7"
                    type="text"
                    required
                    value={materialForm.title}
                    onChange={(e) =>
                      setMaterialForm({ ...materialForm, title: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="training-manage-detail-8" className="block text-sm font-medium text-gray-700 mb-1">
                    Turi *
                  </label>
                  <select id="training-manage-detail-8"
                    value={materialForm.type}
                    onChange={(e) =>
                      setMaterialForm({
                        ...materialForm,
                        type: e.target.value as 'TEXT' | 'AUDIO' | 'VIDEO',
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  >
                    <option value="TEXT">Matn</option>
                    <option value="AUDIO">Audio</option>
                    <option value="VIDEO">Video</option>
                    <option value="IMAGE">Rasm</option>
                  </select>
                </div>
                {materialForm.type === 'TEXT' && (
                  <div>
                    <div id="training-manage-detail-g9" className="block text-sm font-medium text-gray-700 mb-1">
                      Kontent
                    </div>
                    <div role="group" aria-labelledby="training-manage-detail-g9"><RichTextEditor
                      content={materialForm.content || ''}
                      onChange={(content) =>
                        setMaterialForm({
                          ...materialForm,
                          content: content,
                        })
                      }
                    /></div>
                  </div>
                )}
                {(materialForm.type === 'AUDIO' || materialForm.type === 'VIDEO' || materialForm.type === 'IMAGE') && (
                  <>
                    <div>
                      <label htmlFor="training-manage-detail-11" className="block text-sm font-medium text-gray-700 mb-1">
                        Fayl yuklash yoki URL kiritish *
                      </label>

                      {/* File Upload */}
                      <div className="mb-3">
                        <label htmlFor="training-manage-detail-11" className="block text-sm text-gray-600 mb-2">
                          Serverga yuklash:
                        </label>
                        <input id="training-manage-detail-11"
                          type="file"
                          accept={
                            materialForm.type === 'IMAGE'
                              ? 'image/jpeg,image/jpg,image/png,image/gif,image/webp'
                              : materialForm.type === 'VIDEO'
                                ? 'video/mp4,video/mpeg,video/quicktime,video/webm'
                                : 'audio/mpeg,audio/mp3,audio/wav,audio/ogg'
                          }
                          onChange={handleFileChange}
                          disabled={uploadingFile}
                          className="w-full px-3 py-2 border rounded-lg cursor-pointer disabled:opacity-50"
                        />
                        {uploadingFile && (
                          <p className="text-sm text-blue-600 mt-1">Yuklanmoqda...</p>
                        )}
                        {selectedFile && !uploadingFile && (
                          <p className="text-sm text-green-600 mt-1">
                            ✓ {selectedFile.name} tanlandi
                          </p>
                        )}
                        {materialForm.fileUrl && !uploadingFile && (
                          <p className="text-sm text-green-600 mt-1">
                            ✓ Fayl muvaffaqiyatli yuklandi
                          </p>
                        )}
                      </div>

                      {/* URL Input */}
                      <div>
                        <label htmlFor="training-manage-detail-12" className="block text-sm text-gray-600 mb-2">
                          Yoki URL kiritish:
                        </label>
                        <input id="training-manage-detail-12"
                          // type="url" emas: yuklangan faylning "/uploads/..." manzilini brauzer rad etib, formani yubormasdi
                          type="text"
                          inputMode="url"
                          value={materialForm.fileUrl}
                          onChange={(e) =>
                            setMaterialForm({
                              ...materialForm,
                              fileUrl: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border rounded-lg"
                          placeholder={
                            materialForm.type === 'IMAGE'
                              ? 'https://drive.google.com/file/d/... yoki https://example.com/image.jpg'
                              : materialForm.type === 'VIDEO'
                                ? 'https://example.com/file.mp4'
                                : 'https://example.com/file.mp3'
                          }
                        />
                        {materialForm.type === 'IMAGE' && (
                          <p className="text-xs text-gray-500 mt-1">
                            Google Drive linklari avtomatik to'g'ri formatga o'tkaziladi. Fayl "Anyone with the link" rejimida bo'lishi kerak.
                          </p>
                        )}
                      </div>
                    </div>
                    {(materialForm.type === 'AUDIO' || materialForm.type === 'VIDEO') && (
                      <div>
                        <label htmlFor="training-manage-detail-13" className="block text-sm font-medium text-gray-700 mb-1">
                          Davomiyligi (daqiqa)
                        </label>
                        <input id="training-manage-detail-13"
                          type="number"
                          value={materialForm.durationMin || ''}
                          onChange={(e) =>
                            setMaterialForm({
                              ...materialForm,
                              durationMin: e.target.value
                                ? parseInt(e.target.value)
                                : undefined,
                            })
                          }
                          className="w-full px-3 py-2 border rounded-lg"
                        />
                      </div>
                    )}
                  </>
                )}
                <div>
                  <label htmlFor="training-manage-detail-14" className="block text-sm font-medium text-gray-700 mb-1">
                    Tartib raqami
                  </label>
                  <input id="training-manage-detail-14"
                    type="number"
                    value={materialForm.orderIndex}
                    onChange={(e) =>
                      setMaterialForm({
                        ...materialForm,
                        orderIndex: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>
              <div className="flex gap-2 mt-6">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  Saqlash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMaterialModal(false);
                    setSelectedMaterial(null);
                    setMaterialContext(null);
                  }}
                  className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                >
                  Bekor qilish
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* Exam Modal */}
      {showExamModal && (
        <ModalOverlay
          onClose={() => { setShowExamModal(false); setSelectedExam(null); }}
          label={selectedExam ? 'Imtihonni tahrirlash' : 'Yangi imtihon'}
          guardInput
        >
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">
              {selectedExam ? 'Imtihonni Tahrirlash' : 'Yangi Imtihon'}
            </h2>
            <form onSubmit={handleSubmitExam}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="training-manage-detail-15" className="block text-sm font-medium text-gray-700 mb-1">
                    Sarlavha *
                  </label>
                  <input id="training-manage-detail-15"
                    type="text"
                    required
                    value={examForm.title}
                    onChange={(e) =>
                      setExamForm({ ...examForm, title: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="training-manage-detail-16" className="block text-sm font-medium text-gray-700 mb-1">
                    Tavsif
                  </label>
                  <textarea id="training-manage-detail-16"
                    value={examForm.description}
                    onChange={(e) =>
                      setExamForm({ ...examForm, description: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                    rows={3}
                  />
                </div>
                <div>
                  <label htmlFor="training-manage-detail-17" className="block text-sm font-medium text-gray-700 mb-1">
                    O'tish balli (foiz) *
                  </label>
                  <input id="training-manage-detail-17"
                    type="number"
                    required
                    min="0"
                    max="100"
                    value={examForm.passingScore}
                    onChange={(e) =>
                      setExamForm({
                        ...examForm,
                        passingScore: parseInt(e.target.value) || 70,
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="training-manage-detail-18" className="block text-sm font-medium text-gray-700 mb-1">
                    Vaqt cheklovi (daqiqa)
                  </label>
                  <input id="training-manage-detail-18"
                    type="number"
                    value={examForm.timeLimitMin || ''}
                    onChange={(e) =>
                      setExamForm({
                        ...examForm,
                        timeLimitMin: e.target.value
                          ? parseInt(e.target.value)
                          : undefined,
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>
              <div className="flex gap-2 mt-6">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  Saqlash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExamModal(false);
                    setSelectedExam(null);
                  }}
                  className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                >
                  Bekor qilish
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}

