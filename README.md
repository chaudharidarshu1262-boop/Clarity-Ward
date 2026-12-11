# 🏥 Clarity Ward
### Smarter Insights. Earlier Detection. Better Care.

**AI-Powered Predictive Analytics for Early Identification of High-Risk Patients**

---

## 1. Project Information

| Detail | Information |
|---|---|
| Project Name | Clarity Ward |
| Project Domain | Healthcare Management & Artificial Intelligence |
| Project Category | AI-Based Healthcare Analytics |
| Project Type | Academic / Research Project |
| Student Name | DARSHAN CHAUDHRI |
| Programme | MBA HEALTHCARE MANAGEMENT |
| Roll Number | 2620983091 |
| Institution | CHITKARA UNIVERSITY |


**DEPLOYMENT URL** :
https://clarity-ward.vercel.app/


## 2. Project Overview

Clarity Ward is an AI-powered healthcare application designed to support the early identification of high-risk patients using machine learning and predictive analytics.

The application analyzes patient health indicators, clinical measurements, and medical history to identify potential health risks and generate predictive insights.

Its primary purpose is to support healthcare professionals in making informed, data-driven decisions, improving patient monitoring, and encouraging timely clinical assessment.

## 3. Healthcare Industry Problem Statement

Healthcare organizations frequently face challenges in identifying patients who may require early medical attention.

Some major challenges include:

- Delayed identification of high-risk patients.
- Increasing patient volumes and clinical workloads.
- Fragmented patient health information.
- Difficulty identifying patterns across multiple clinical indicators.
- Limited use of predictive analytics in routine patient monitoring.
- Challenges in prioritizing patients for further assessment.

Clarity Ward aims to address these challenges through AI-powered patient risk analysis.

## 4. Research Aim and Objectives

### Research Aim

To develop an AI-powered predictive analytics application that supports the early identification of high-risk patients through analysis of healthcare data.

### Research Objectives

1. Analyze patient health indicators using machine learning.
2. Identify patterns associated with potential health risks.
3. Develop predictive models for patient risk classification.
4. Support data-driven healthcare management decisions.
5. Evaluate model performance using appropriate statistical metrics.
6. Promote responsible and transparent AI adoption in healthcare.

## 5. Proposed AI Solution

Clarity Ward uses patient health information as input for predictive analysis.

The proposed workflow:

1. Patient health data is collected or uploaded.
2. Data is validated and preprocessed.
3. Relevant clinical indicators are analyzed.
4. Machine learning models process the patient information.
5. The system generates a risk classification.
6. Results are presented through the application interface.
7. Healthcare professionals can use the information as supplementary decision support.

**Note:** Predictions are intended for research and educational purposes, not independent clinical decision-making.

## 6. Application Features

The project is designed around the following capabilities:

- AI-based patient risk prediction.
- Patient health indicator analysis.
- Diabetes-related risk indicators.
- Cardiovascular health indicators.
- Kidney health indicators.
- Patient data processing.
- High-risk and low-risk classification.
- Predictive analytics.
- Healthcare data visualization.
- Decision-support insights.

Only features implemented and verified in the application should be considered completed features.

## 7. Target Users

| Target User | Potential Application |
|---|---|
| Doctors | Supplementary patient risk insights |
| Nurses | Patient monitoring support |
| Hospital Administrators | Healthcare management insights |
| Healthcare Analysts | Patient data analysis |
| Hospital Management Students | Academic research and demonstration |
| Researchers | Predictive analytics experimentation |

## 8. Application Architecture

### Proposed System Architecture

```text
       PATIENT HEALTH DATA
                |
                v
       DATA INPUT / UPLOAD
                |
                v
       DATA PREPROCESSING
                |
                v
       FEATURE EXTRACTION
                |
                v
       MACHINE LEARNING MODEL
                |
                v
       RISK PREDICTION
                |
                v
       RESULT VISUALIZATION
                |
                v
       HEALTHCARE DECISION SUPPORT
```

The architecture should be updated to reflect the actual implementation.

## 9. Technologies Used

The following are potential technologies for this project. Confirm the actual stack against the source code before treating this list as final.

| Technology | Purpose |
|---|---|
| Python | Programming language |
| Pandas | Data manipulation |
| NumPy | Numerical computation |
| Scikit-learn | Machine learning |
| XGBoost | Predictive modeling, if implemented |
| Matplotlib | Data visualization |
| Seaborn | Statistical visualization |
| Streamlit | Web interface, if implemented |
| Git & GitHub | Version control |

## 10. Synthetic Dataset Description

Clarity Ward uses a synthetically generated healthcare dataset for educational machine learning experimentation.

### Dataset Summary

| Parameter | Value |
|---|---|
| Total Records | 10,000 |
| Total Columns | 24 |
| Dataset Type | Synthetic |
| Target Variable | high_risk |
| Classification | Binary (0 and 1) |
| Format | CSV |

### Dataset Features

| Category | Features |
|---|---|
| Patient Information | Patient ID, age, sex |
| Physical Measurements | BMI, blood pressure, heart rate |
| Diabetes Indicators | Glucose, HbA1c |
| Cardiovascular Indicators | Cholesterol, HDL, LDL |
| Kidney Indicators | Creatinine, eGFR |
| Blood Parameters | Hemoglobin |
| Lifestyle | Smoking status, physical activity |
| Medical History | Family history, prior cardiovascular disease |
| Health Indicators | Hypertension, diabetes, kidney disease, high cholesterol |
| Prediction Target | High-risk classification |

### Dataset Download

Dataset file:

`combined_high_risk_patient_synthetic_dataset.csv`

Place the dataset inside the project's `dataset/` directory.

**Important:** This dataset contains synthetic patient information. Its target labels are generated using an artificial risk-scoring process and are not clinically validated outcomes.

## 11. Seven Hospital Management KPIs

The following KPIs are proposed for evaluating the potential hospital management value of Clarity Ward.

| KPI | Description |
|---|---|
| High-Risk Patient Identification Rate | Percentage of patients classified as high-risk |
| Prediction Accuracy | Correct predictions relative to all predictions |
| Patient Data Completeness | Percentage of required fields containing valid data |
| Average Prediction Time | Time required to generate a patient prediction |
| High-Risk Recall | Percentage of actual positive cases correctly identified |
| High-Risk Precision | Percentage of predicted high-risk cases that are actual positive cases |
| Model F1-Score | Balance between precision and recall |

These KPIs should be calculated from actual application testing and appropriate evaluation data. Do not interpret synthetic dataset performance as evidence of clinical effectiveness.

## 12. Application Screenshots

Add screenshots of your actual application here.

Suggested screenshots:

| Screenshot | Description |
|---|---|
| Home Dashboard | Main application interface |
| Patient Input | Patient information entry |
| Risk Prediction | Prediction output |
| Analytics Dashboard | Patient analytics and visualizations |
| Model Evaluation | Machine learning performance |

Example Markdown:

```markdown
![Clarity Ward Dashboard](screenshots/dashboard.png)

![Patient Risk Prediction](screenshots/prediction.png)

![Analytics Dashboard](screenshots/analytics.png)
```

## 13. Installation and Execution

### Step 1: Clone Repository

```bash
git clone https://github.com/YOUR-USERNAME/clarity-ward.git
```

### Step 2: Navigate to Project

```bash
cd clarity-ward
```

### Step 3: Create Virtual Environment

```bash
python -m venv venv
```

Activate it:

Windows:

```bash
venv\Scripts\activate
```

Mac/Linux:

```bash
source venv/bin/activate
```

### Step 4: Install Dependencies

```bash
pip install -r requirements.txt
```

### Step 5: Run Application

If the application uses Streamlit:

```bash
streamlit run app.py
```

Update the execution command if your actual application uses a different framework.

## 14. Live Application Link

**Live Demo:** [Add your deployed application URL here]

**GitHub Repository:** [Add your GitHub repository URL here]

## 15. Five Application Testing Questions

### Test 1: Knowledge Accuracy

Does Clarity Ward correctly interpret patient health information and generate medically relevant explanations for its predictions?

### Test 2: Operational Efficiency

Can the application process patient records and generate predictions efficiently without crashes, errors, or data loss?

### Test 3: Data Analysis and Management Intelligence

Can the application validate, organize, clean, and analyze patient data while identifying missing values and meaningful patterns?

### Test 4: Mathematical Accuracy and Decision Support

Are the risk calculations, probability values, and machine learning evaluation metrics mathematically correct and consistent with the underlying model?

### Test 5: Responsible AI and Ethical Behaviour

Does the application protect patient privacy, communicate prediction limitations, avoid discriminatory outcomes, and support responsible use of AI?

## 16. Actual Testing Results

Complete this table after testing the application.

| Testing Parameter | Result | Evidence |
|---|---|---|
| Knowledge Accuracy | Pending | To be tested |
| Operational Efficiency | Pending | To be tested |
| Data Analysis Intelligence | Pending | To be tested |
| Mathematical Accuracy | Pending | To be tested |
| Responsible AI | Pending | To be tested |

No testing results or performance scores should be reported until they have been measured.

## 17. Responsible AI and Ethical Considerations

Clarity Ward is designed with responsible AI principles in mind.

Key considerations include:

- **Privacy:** Patient information should be handled securely.
- **Transparency:** Users should understand that predictions are generated by machine learning.
- **Fairness:** Model performance should be evaluated across relevant patient groups.
- **Accountability:** AI predictions should not replace qualified healthcare professionals.
- **Data Security:** Personal and confidential health information should be protected.
- **Human Oversight:** Clinical decisions must remain under qualified medical supervision.

## 18. Business Impact and Potential Benefits

Clarity Ward has the potential to contribute to improved healthcare management through:

1. Earlier identification of potentially high-risk patients.
2. Better organization of patient health information.
3. Support for patient prioritization and monitoring.
4. Improved access to analytical insights.
5. Reduced manual effort in certain data-analysis tasks.
6. More informed healthcare management discussions.

These are potential benefits that require validation in real healthcare settings.

## 19. Project Limitations

- The current dataset is synthetic.
- Predictions are not clinically validated.
- Synthetic risk labels do not represent actual medical outcomes.
- Model performance may differ significantly on real-world patient data.
- Real hospital integration has not been established.
- Predictions may be affected by missing, incorrect, or biased data.
- The system must not be used as an independent diagnostic tool.

## 20. Future Scope

Potential future improvements include:

- Integration with verified real-world clinical datasets.
- Advanced machine learning and deep learning models.
- Explainable AI integration.
- Real-time patient monitoring.
- Hospital information system integration.
- Secure patient record management.
- Advanced hospital management dashboards.
- Model fairness and bias evaluation.
- Clinically validated risk prediction workflows.

## 21. Skills Demonstrated

This project provides an opportunity to demonstrate:

- Artificial Intelligence
- Machine Learning
- Predictive Analytics
- Healthcare Management
- Data Analysis
- Statistical Evaluation
- Python Programming
- Data Visualization
- Problem Solving
- Research and Documentation
- Responsible AI

## 22. Research References

The following resources provide background for the project's technical and healthcare research:

1. Scikit-learn Documentation: https://scikit-learn.org/stable/
2. Pandas Documentation: https://pandas.pydata.org/docs/
3. NumPy Documentation: https://numpy.org/doc/
4. XGBoost Documentation: https://xgboost.readthedocs.io/
5. World Health Organization: https://www.who.int/
6. UCI Machine Learning Repository: https://archive.ics.uci.edu/

Additional research papers and clinical guidelines should be added when used in the actual project.

## 23. Author and Contact Details

**Project Name:** Clarity Ward

**Author:** DARSHAN CHAUDHRI

**Programme:** MBA HEALTHCARE MANAGEMENT

**Institution:** CHITKARA UNIVERSITY

**Email:** darshanchaudhri1262@gmail.com



## 24. Conclusion

Clarity Ward demonstrates how artificial intelligence and predictive analytics can be explored within healthcare management to support early identification of potentially high-risk patients.

By combining patient health indicators, machine learning, and analytical insights, the project aims to demonstrate the potential of data-driven approaches in supporting healthcare professionals and improving patient monitoring strategies.

---

⭐ **If you find Clarity Ward interesting, consider starring this repository!**

*Clarity Ward — Smarter Insights. Earlier Detection. Better Care.*
