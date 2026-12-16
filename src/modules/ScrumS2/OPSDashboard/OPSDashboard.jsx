import React, { useState, useEffect, useCallback } from 'react';
import './opsdStyles.css';
import DateNav from './DateNav';
// import { OpsDashboardDAO } from 'core/opsDashboard/opsDashboardDAO'; // TODO: adjust import path to match your project structure
import { periodRange, periodLabel } from './dateNavUtils';
import { pctOf, statusClass, metricStatus } from './sectionMath';
import moment from 'moment';
import { TaDashboardDAO } from "core/taDashboard/taDashboardDRO";
import TickMark from "assets/svg/assignCurrect.svg";
import { Tabs, Select, Table, Modal, Tooltip, Skeleton, message, Dropdown, Menu, Spin, Radio, Checkbox } from "antd";
import Diamond from "assets/svg/diamond.svg";
import { HTTPStatusCode } from "constants/network";
import { All_Hiring_Request_Utils } from "shared/utils/all_hiring_request_util";
import Cross from 'assets/svg/redCross.svg'
import { downloadToExcel } from "modules/report/reportUtils";
// ---------- column/row config ----------


const TA_COLUMNS = [
    {
        key: 'tA_PipelineStr',
        label: 'CF Active Pipeline',
        labelTag: <>CF Active <br /> Pipeline</>
    },
    {
        key: 'tA_PreonboardingCarryFwdPipelineStr',
        label: 'CF Pre. Pipeline',
        labelTag: <>CF Pre. <br /> Pipeline</>
    },
    {
        key: 'tA_ThismonthPipelineStr',
        label: 'Assigned',
        labelTag: <>Assigned</>
    },
    {
        key: 'tA_TotalPipelineStr',
        label: 'Total Pipeline',
        labelTag: <>Total <br /> Pipeline</>
    },
    {
        key: 'tA_TotalActivePipelineStr',
        label: 'Active Pipeline',
        labelTag: <>Active <br /> Pipeline</>
    },
    {
        key: 'profilesShared',
        label: 'Profile Shipped',
        labelTag: <>Profile <br /> Shipped</>
    },
    {
        key: 'uniqueCalls',
        label: 'Unique Calls',
        labelTag: <>Unique <br /> Calls</>
    },
     {
        key: 'r1InterviewScheduled',
        label: 'R1S',
        labelTag: <>R1 <br /> Schedule</>
    },
    {
        key: 'r2InterviewScheduled',
        label: 'R2S',
       labelTag: <>R2 <br /> Schedule</>
    },
    {
        key: 'r3InterviewScheduled',
        label: 'R3S',
      labelTag: <>R3 <br /> Schedule</>
    },
    {
        key: 'r1InterviewCompleted',
        label: 'R1',
        labelTag: <>R1</>
    },
    {
        key: 'r2InterviewCompleted',
        label: 'R2',
        labelTag: <>R2</>
    },
    {
        key: 'r3InterviewCompleted',
        label: 'R3',
        labelTag: <>R3</>
    },
    {
        key: 'interviewReject',
        label: 'Int. Reject',
        labelTag: <>Int. <br /> Reject</>
    },
    {
        key: 'selection',
        label: 'Selection',
        labelTag: <>Selection</>
    },
    {
        key: 'negotiationRevenueStr',
        label: 'Selection Revenue',
        labelTag: <>Selection <br /> Revenue</>
    },
    {
        key: 'backout',
        label: 'Backout',
        labelTag: <>Backout</>
    },
    {
        key: 'backoutRevenueStr',
        label: 'Backout Revenue',
        labelTag: <>Backout <br /> Revenue</>
    },
    {
        key: 'dropout',
        label: 'Dropout',
        labelTag: <>Dropout</>
    },
    {
        key: 'dropoutRevenueStr',
        label: 'Dropout Revenue',
        labelTag: <>Dropout <br /> Revenue</>
    },
    {
        key: 'net_selection',
        label: 'Net Selection',
        labelTag: <>Net <br /> Selection</>
    },
    {
        key: 'joined',
        label: 'Joined',
        labelTag: <>Joined</>
    },
    {
        key: 'joinedRevenueStr',
        label: 'Joined Revenue',
        labelTag: <>Joined <br /> Revenue</>
    },
    {
        key: 'postJoinedBackout',
        label: 'Post Joined Backout',
        labelTag: <>Post Joined <br /> Backout</>
    },
    {
        key: 'postJoinedBackoutRevenueStr',
        label: 'Post Joined Backout Revenue',
        labelTag: <>Post Joined <br /> Backout Revenue</>
    },
    {
        key: 'net_joined',
        label: 'Net Joined',
        labelTag: <>Net <br /> Joined</>
    },
];

const QUAL_WOW_METRICS = [
    { key: 'avgProfileSelectioninDays', label: 'Selection in Days', valKey: 'avgProfileSelection' },
    { key: 'profiletoSelect', label: 'Profile to Select', valKey: 'prtoSelect' },
    { key: 'interviewtoSelect', label: 'INT. to Select', valKey: 'inttoSelect' },
];
const QUAL_LOG_METRICS = [
    { key: 'dropout_RevenueStr', label: 'Dropouts', stageID: "D" },
    { key: 'backout_RevenueStr', label: 'Backouts', stageID: "B" },
    { key: 'lost_RevenueStr', label: 'Post Joining Backouts', stageID: "PJB" },
];

const TAB_NAME_MAP = { daily: 'D', weekly: 'W', monthly: 'M', quarterly: 'Q', range: 'R' };

// Sorted [{row, idx}] list for a qual table — purely a view convenience,
// local to this component, never sent back to the server.
function sortedIndices(tas, sortCol, sortDir) {
    const indexed = tas.map((row, idx) => ({ row, idx }));
    if (!sortCol) return indexed;
    return indexed.sort((a, b) => {
        const av = parseFloat(a.row[sortCol]);
        const bv = parseFloat(b.row[sortCol]);
        const aNa = isNaN(av);
        const bNa = isNaN(bv);
        if (aNa && bNa) return 0;
        if (aNa) return 1;
        if (bNa) return -1;
        return (av - bv) * sortDir;
    });
}


function OPSDashboard({ selectedHead }) {
    // ============================================================
    // 1. POD PRODUCTIVITY (funnel)
    // ============================================================
    const [podDate, setPODDate] = useState(new Date());
    const [podDateType, setPODDateType] = useState('monthly');
    const [funnelData, setFunnelData] = useState([]);
    const [funnelLoading, setFunnelLoading] = useState(true);

    const getDateRangeValue = (dateType, range) => {
        if (dateType === 'daily') {
            // e.g. "2026-09-08"
            return moment(range.from).format('YYYY-MM-DD');
        } else if (dateType === 'weekly') {
            // week-of-month, based on the day-of-month of the week's Monday (range.from)
            // e.g. Monday falls on the 8th -> ceil(8/7) = 2 -> "W2"
            const weekOfMonth = Math.ceil(moment(range.from).date() / 7);
            return `W${weekOfMonth}`;
        } else if (dateType === 'monthly') {
            // e.g. September -> "9" (no leading zero)
            return moment(range.from).format('M');
        } else if (dateType === 'quarterly') {
            return `Q${moment(range.from).quarter()}`; // moment's .quarter() returns 1-4 directly
        } else if (dateType === 'range') {
            // No single "bucket" concept applies to an arbitrary custom span —
            // unlike W1/M9/Q3, there's no short code that captures both ends.
            // Sending both boundary dates joined with an underscore, e.g.
            // "2026-09-02_2026-09-24" — ⚠️ confirm this is the format/delimiter
            // the backend actually expects for Tab_Value when Tab_Name is "R".
            return `${moment(range.from).format('YYYY-MM-DD')} to ${moment(range.to).format('YYYY-MM-DD')}`;
        }
    }

    const getPODTableDate = async (podDateType, range) => {
        let pl = {
            TAHeadUserID: selectedHead,
            Tab_Name: TAB_NAME_MAP[podDateType] || podDateType,
            Month: moment(range.from).format('MM'),
            Year: moment(range.from).format('YYYY'),
            Tab_Value: getDateRangeValue(podDateType, range),
            FromDateStr: TAB_NAME_MAP[podDateType] === 'R' ? getDateRangeValue(podDateType, range).split('to')[0]?.trim() : "",
            ToDateStr: TAB_NAME_MAP[podDateType] === 'R' ? getDateRangeValue(podDateType, range).split('to')[1]?.trim() : ""

        }

        setFunnelLoading(true);
        let result = await TaDashboardDAO.getPODTableDataDAO(pl);
        setFunnelLoading(false);

        if (result?.statusCode === 200) {
            setFunnelData(result.responseBody)
        } else {
            setFunnelData([])
        }
    }

    useEffect(() => {
        if (selectedHead) {
            const range = periodRange(podDateType, podDate);
            getPODTableDate(podDateType, range)
        }


    }, [podDate, podDateType, selectedHead]);

    // ============================================================
    // 5. PIPELINE & REVENUE SUMMARY
    // ============================================================
    const [pipelineDate, setPipelineDate] = useState(new Date());
    const [pipelineDateType, setPipelineDateType] = useState('monthly');
    const [pipeData, setPipeData] = useState(null);
    const [pipeLoading, setPipeLoading] = useState(true);

    const getPipelineTableDate = async (pipelineDateType, range) => {
        let pl = {
            TAHeadUserID: selectedHead,
            Tab_Name: TAB_NAME_MAP[pipelineDateType] || pipelineDateType,
            Month: moment(range.from).format('MM'),
            Year: moment(range.from).format('YYYY'),
            Tab_Value: getDateRangeValue(pipelineDateType, range)
        }

        setPipeLoading(true);
        let result = await TaDashboardDAO.getPIPELINETableDataDAO(pl);
        setPipeLoading(false);
        if (result?.statusCode === 200) {
            setPipeData(result.responseBody)
        } else {
            setPipeData([])
        }

    }

    useEffect(() => {
        if (selectedHead) {
            const range = periodRange(pipelineDateType, pipelineDate);
            getPipelineTableDate(pipelineDateType, range)
        }

        // OpsDashboardDAO.getPipelineDataDAO(range)
        //     .then((res) => setPipeData(res.responseBody))
        //     .finally(() => setPipeLoading(false));
    }, [pipelineDate, pipelineDateType, selectedHead]);

    const pipeNum = (key) => parseFloat(pipeData?.[key]?.revenue) || 0;
    const totalPipeline = pipeData ? pipeNum('carryForward') + pipeNum('addedNew') + pipeNum('addedExisting') : 0;
    const wonPct = totalPipeline === 0 ? null : Math.round((pipeNum('won') / totalPipeline) * 100);

    // ============================================================
    // 2. TEAM PERFORMANCE (ta)
    // ============================================================
    const [performanceDate, setPerformanceDate] = useState(new Date());
    const [performanceDateType, setPerformanceDateType] = useState('monthly');
    const [taData, setTaData] = useState(null);
    const [taLoading, setTaLoading] = useState(true);
    const [showTalentProfiles, setShowTalentProfiles] = useState(false);
    const [profileInfo, setInfoforProfile] = useState({});
    const [loadingTalentProfile, setLoadingTalentProfile] = useState(false);
    const [hrTalentList, setHRTalentList] = useState([]);
    const [filteredTalentList, setFilteredTalentList] = useState(hrTalentList);
    const [colTextVal, setColTextVal] = useState('')
    const [colLabelVal, setColLabelVal] = useState('')
    const [isCarryForwardPipelineClicked, setIsCarryForwardPipelineClicked] = useState(false);
    const [isCarryForwardPreonbordClicked, setIsCarryForwardPreonbordClicked] = useState(false);
    const [isPipelineClicked, setIsPipelineClicked] = useState(false);
    const [isTable1Clicked, setIsTable1Clicked] = useState(false)
    const [isTable2Clicked, setIsTable2Clicked] = useState(false)
    const [isTable3Clicked, setIsTable3Clicked] = useState(false)
    const [isTable4Clicked, setIsTable4Clicked] = useState(false)
    const [isTable5Clicked, setIsTable5Clicked] = useState(false)
    const [revenueColumn, setRevenueColumn] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const parsedLocalTaColumns = JSON.parse(localStorage.getItem('taTableColumns'))
    const [taColumns, setTAColumns] = useState(parsedLocalTaColumns ?? TA_COLUMNS.map(i => i.key))

    // useEffect(() => {
    //     setTAColumns(TA_COLUMNS.map(i => i.key))
    // }, [])

    useEffect(() => {
        localStorage.setItem('taTableColumns', JSON.stringify(taColumns))
    }, [taColumns])

    const toggleColumn = (key) => {
        setTAColumns((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };
    const selectAllColumns = () => setTAColumns(TA_COLUMNS.map((c) => c.key));
    const clearAllColumns = () => setTAColumns([]);

    const columnPickerOverlay = (
        <div className="column-picker-panel">
            <div className="column-picker-actions">
                <button type="button" onClick={selectAllColumns}>Select all</button>
                <button type="button" onClick={clearAllColumns}>Clear all</button>
            </div>
            <div className="column-picker-list">
                {TA_COLUMNS.map((c) => (
                    <label key={c.key} className="column-picker-item">
                        <Checkbox
                            checked={taColumns.includes(c.key)}
                            onChange={() => toggleColumn(c.key)}
                        />
                        <span>{c.label}</span>
                    </label>
                ))}
            </div>
        </div>
    );

    const getTAProformanceTableData = useCallback(async (performanceDateType, range) => {
        let pl = {
            TAHeadUserID: selectedHead,
            Tab_Name: TAB_NAME_MAP[performanceDateType] || performanceDateType,
            Month: moment(range.from).format('MM'),
            Year: moment(range.from).format('YYYY'),
            Tab_Value: getDateRangeValue(performanceDateType, range),
            FromDateStr: TAB_NAME_MAP[performanceDateType] === 'R' ? getDateRangeValue(performanceDateType, range).split('to')[0]?.trim() : "",
            ToDateStr: TAB_NAME_MAP[performanceDateType] === 'R' ? getDateRangeValue(performanceDateType, range).split('to')[1]?.trim() : ""

        }

        setTaLoading(true);
        let result = await TaDashboardDAO.getTAProformanceTableDataDAO(pl);
        setTaLoading(false);
        if (result?.statusCode === 200) {
            setTaData(result.responseBody)
        } else {
            setTaData([])
        }

    }, [performanceDateType, performanceDate, selectedHead]);

    useEffect(() => {
        if (selectedHead) {
            const range = periodRange(performanceDateType, performanceDate);
            getTAProformanceTableData(performanceDateType, range)
        }

        // OpsDashboardDAO.getTeamPerformanceDAO(range)
        //     .then((res) => setTaData(res.responseBody))
        //     .finally(() => setTaLoading(false));
    }, [performanceDate, performanceDateType, selectedHead]);

    const showTaGoal = performanceDateType === 'monthly' || performanceDateType === 'quarterly';

    // ============================================================
    // 3. CUSTOMER EXPERIENCE — WOW FACTOR (qualWow)
    // ============================================================
    const [wowDate, setWowDate] = useState(new Date());
    const [wowDateType, setWowDateType] = useState('monthly');
    const [qualWowData, setQualWowData] = useState(null);
    const [wowLoading, setWowLoading] = useState(true);
    const [wowSortCol, setWowSortCol] = useState(null);
    const [wowSortDir, setWowSortDir] = useState(1);

    const getWOWTableData = useCallback(async (wowDateType, range) => {
        let pl = {
            TAHeadUserID: selectedHead,
            Tab_Name: TAB_NAME_MAP[wowDateType] || wowDateType,
            Month: moment(range.from).format('MM'),
            Year: moment(range.from).format('YYYY'),
            Tab_Value: getDateRangeValue(wowDateType, range)
        }

        setWowLoading(true);
        let result = await TaDashboardDAO.getWowTableDataDAO(pl);
        setWowLoading(false);
        if (result?.statusCode === 200) {
            setQualWowData(result.responseBody)
        } else {
            setQualWowData(null)
        }

    }, [wowDateType, wowDate, selectedHead]);

    useEffect(() => {
        if (selectedHead) {
            const range = periodRange(wowDateType, wowDate);
            getWOWTableData(wowDateType, range)
        }

        // OpsDashboardDAO.getWowExperienceDAO(range)
        //     .then((res) => setQualWowData(res.responseBody))
        //     .finally(() => setWowLoading(false));
    }, [wowDate, wowDateType, selectedHead]);

    const toggleWowSort = (col) => {
        setWowSortDir((prevDir) => (wowSortCol === col ? -prevDir : 1));
        setWowSortCol(col);
    };

    // ============================================================
    // 4. CUSTOMER EXPERIENCE — LOGISTICS (qualLog)
    // ============================================================
    const [logDate, setLogDate] = useState(new Date());
    const [logDateType, setLogDateType] = useState('monthly');
    const [qualLogData, setQualLogData] = useState(null);
    const [logLoading, setLogLoading] = useState(true);
    const [logSortCol, setLogSortCol] = useState(null);
    const [logSortDir, setLogSortDir] = useState(1);


    const getLogisticsTableData = useCallback(async (logDateType, range) => {
        let pl = {
            TAHeadUserID: selectedHead,
            Tab_Name: TAB_NAME_MAP[logDateType] || logDateType,
            Month: moment(range.from).format('MM'),
            Year: moment(range.from).format('YYYY'),
            Tab_Value: getDateRangeValue(logDateType, range),
            FromDateStr: TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[0]?.trim() : "",
            ToDateStr: TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[1]?.trim() : ""
        }

        setLogLoading(true);
        let result = await TaDashboardDAO.getLogisticsTableDataDAO(pl);
        setLogLoading(false);
        if (result?.statusCode === 200) {
            setQualLogData(result.responseBody)
        } else {
            setQualLogData(null)
        }

    }, [logDateType, logDate, selectedHead]);

    // useEffect(() => {

    //     if (selectedHead) {
    //         const range = periodRange(logDateType, logDate);
    //         getLogisticsTableData(logDateType, range)
    //     }

    //     // OpsDashboardDAO.getLogisticsExperienceDAO(range)
    //     //     .then((res) => setQualLogData(res.responseBody))
    //     //     .finally(() => setLogLoading(false));
    // }, [logDate, logDateType, selectedHead]);

    const toggleLogSort = (col) => {
        setLogSortDir((prevDir) => (logSortCol === col ? -prevDir : 1));
        setLogSortCol(col);
    };


    const popupSellHeadStyle = { fontSize: '12px' }
    const popupSellStyle = { fontSize: '10px', textAlign: 'start', display: 'flex' }

    const getExcelColumns = () => {
        const tableColumns = ProfileColumns();

        const getTitle = (title) => {
            if (typeof title === "string") return title;

            const children = title?.props?.children;

            if (Array.isArray(children)) {
                return children
                    .map(child =>
                        typeof child === "string"
                            ? child
                            : child?.props?.children || ""
                    )
                    .join(" ")
                    .replace(/\s+/g, " ")
                    .trim();
            }

            return children || "";
        };

        return tableColumns
            .filter(col => col.key && getTitle(col.title).trim() !== "")
            .map(col => ({
                title: getTitle(col.title),
                key: col.key
            }));
    };

    const handleTalentExport = (apiData) => {


        const tableColumns = getExcelColumns()

        let DataToExport = apiData.map((data) => {
            let obj = {};
            tableColumns.map(
                (val) => {
                    if (val.key === "uplersFeesPer") {
                        obj[`${val.title}`] = `${data[`${val.key}`]} %`
                    }
                    if (val.key === "uplersFees") {
                        obj[`${val.title}`] = `$${data[`${val.key}`]}`
                    }
                    val.title !== " " && (obj[`${val.title}`] = data[`${val.key}`])
                });
            return obj;
        });
        downloadToExcel(DataToExport, `${(isTable3Clicked) ? profileInfo?.recruiter : profileInfo?.stage}  (${colTextVal})`);
    };



    const CompanyPopupCell = ({ text, result }) => {
        return <span style={popupSellStyle}>{text}  {result.companyCategory === "Diamond" && <img
            src={Diamond}
            alt="info"
            style={{ width: "15px", height: "15px", marginLeft: '10px' }}
        />}</span>
    }

    const hasTalentColumn = (columns) => {
        return columns.some((col) => col.dataIndex === "talent");
    };

    const ProfileColumns = () => {


        if (isTable1Clicked) {
            if (profileInfo.stage_ID === "R1" || profileInfo.stage_ID === "R2" || profileInfo.stage_ID === "R3") {
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Action Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text, result) => {
                            return <CompanyPopupCell text={text} result={result} />
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Talent</span>,
                        dataIndex: "talent",
                        key: "talent",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
  {
                        title: <span style={popupSellHeadStyle}>TA</span>,
                        dataIndex: "taName",
                        key: "taName",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Slot/Remark</span>,
                        dataIndex: "remarks",
                        key: "remarks",
                        width: "350px",
                        render: (text, result) => {
                            return <div style={popupSellStyle} dangerouslySetInnerHTML={{ __html: text?.replace(/\n/g, "<br/>") }}></div>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },


                ];
            }
            if (profileInfo.stage === "Selection / Preonboarding" || profileInfo.stage === "Joined" || profileInfo.stage === "Net Selection" || profileInfo.stage === 'Net Joined') {
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Action Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text, result) => {
                            return <CompanyPopupCell text={text} result={result} />
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Talent</span>,
                        dataIndex: "talent",
                        key: "talent",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
  {
                        title: <span style={popupSellHeadStyle}>TA</span>,
                        dataIndex: "taName",
                        key: "taName",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Revenue</span>,
                        dataIndex: "revenueStr",
                        key: "revenueStr",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    // {
                    //     title: <span style={popupSellHeadStyle}>Slot/Remark</span>,
                    //     dataIndex: "remarks",
                    //     key: "remarks",
                    //     width: "350px",
                    //     render: (text, result) => {
                    //         return <div style={popupSellStyle} dangerouslySetInnerHTML={{ __html: text?.replace(/\n/g, "<br/>") }}></div>
                    //     }
                    // }



                ];
            }
            if(profileInfo?.stage_ID === 'ProfileShare'){
                 return [
                {
                    title: <span style={popupSellHeadStyle}>Action Date</span>,
                    dataIndex: "actionDateStr",
                    key: "actionDateStr",
                    width: "150px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                }, {
                    title: <span style={popupSellHeadStyle}>Company</span>,
                    dataIndex: "company",
                    key: "company",
                    width: "150px",
                    render: (text, result) => {
                        return <CompanyPopupCell text={text} result={result} />
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR #</span>,
                    dataIndex: "hR_Number",
                    key: "hR_Number",
                    width: "170px",
                    render: (text, value) => {
                        return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Title</span>,
                    dataIndex: "hR_Title",
                    key: "hR_Title",
                    width: "200px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>Talent</span>,
                    dataIndex: "talent",
                    key: "talent",
                    width: "100px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
  {
                        title: <span style={popupSellHeadStyle}>TA</span>,
                        dataIndex: "taName",
                        key: "taName",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                {
                    title: <span style={popupSellHeadStyle}>HR Status</span>,
                    dataIndex: "hrStatus",
                    key: "hrStatus",
                    width: "170px",
                    render: (_, param) => {
                        return All_Hiring_Request_Utils.GETHRSTATUS(
                            param?.hrStatusCode,
                            param?.hrStatus
                        );
                    }
                },
 {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

            ];
            }
            return [
                {
                    title: <span style={popupSellHeadStyle}>Action Date</span>,
                    dataIndex: "actionDateStr",
                    key: "actionDateStr",
                    width: "150px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                }, {
                    title: <span style={popupSellHeadStyle}>Company</span>,
                    dataIndex: "company",
                    key: "company",
                    width: "150px",
                    render: (text, result) => {
                        return <CompanyPopupCell text={text} result={result} />
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR #</span>,
                    dataIndex: "hR_Number",
                    key: "hR_Number",
                    width: "170px",
                    render: (text, value) => {
                        return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Title</span>,
                    dataIndex: "hR_Title",
                    key: "hR_Title",
                    width: "200px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>Talent</span>,
                    dataIndex: "talent",
                    key: "talent",
                    width: "100px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
  {
                        title: <span style={popupSellHeadStyle}>TA</span>,
                        dataIndex: "taName",
                        key: "taName",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                {
                    title: <span style={popupSellHeadStyle}>HR Status</span>,
                    dataIndex: "hrStatus",
                    key: "hrStatus",
                    width: "170px",
                    render: (_, param) => {
                        return All_Hiring_Request_Utils.GETHRSTATUS(
                            param?.hrStatusCode,
                            param?.hrStatus
                        );
                    }
                },


            ];
        }


        if (isTable2Clicked) {
            if (profileInfo.stage === "Net Joined" || profileInfo.stage === "Net Selection" || profileInfo.stage === "Selection" ) {
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Action Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text, result) => {
                            return <CompanyPopupCell text={text} result={result} />
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Talent</span>,
                        dataIndex: "talent",
                        key: "talent",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

                    {
                        title: <span style={popupSellHeadStyle}>Revenue</span>,
                        dataIndex: "revenueStr",
                        key: "revenueStr",
                        width: "100px",
                        render: (text, result) => {

                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

                    {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

                ];
            }

             if (profileInfo.stage_ID === 'L') {
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Action Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text, result) => {
                            return <CompanyPopupCell text={text} result={result} />
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    

                    {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

                ];
            }

            if( profileInfo.stage_ID === 'CF'){
                     return [
                     {
                    title: <span style={popupSellHeadStyle}>Action Date</span>,
                    dataIndex: "actionDateStr",
                    key: "actionDateStr",
                    width: "150px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                }, {
                    title: <span style={popupSellHeadStyle}>Company</span>,
                    dataIndex: "company",
                    key: "company",
                    width: "150px",
                    render: (text, result) => {
                        return <CompanyPopupCell text={text} result={result} />
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR #</span>,
                    dataIndex: "hR_Number",
                    key: "hR_Number",
                    width: "170px",
                    render: (text, value) => {
                        return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Title</span>,
                    dataIndex: "hR_Title",
                    key: "hR_Title",
                    width: "200px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },


                {
                    title: <span style={popupSellHeadStyle}>Pipeline</span>,
                    dataIndex: "hR_PipelineStr",
                    key: "hR_PipelineStr",
                    width: "100px",
                    render: (text, result) => {

                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Status</span>,
                    dataIndex: "hrStatus",
                    key: "hrStatus",
                    width: "170px",
                    render: (_, param) => {
                        return All_Hiring_Request_Utils.GETHRSTATUS(
                            param?.hrStatusCode,
                            param?.hrStatus
                        );
                    }
                },
                      {
                        title: <span style={popupSellHeadStyle}>Carry Forward Status</span>,
                        dataIndex: "carryFwd_HRStatus",
                        key: "carryFwd_HRStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.carryFwd_HRStatusCode,
                                param?.carryFwd_HRStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

                ];
            }

            return [
                {
                    title: <span style={popupSellHeadStyle}>Action Date</span>,
                    dataIndex: "actionDateStr",
                    key: "actionDateStr",
                    width: "150px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                }, {
                    title: <span style={popupSellHeadStyle}>Company</span>,
                    dataIndex: "company",
                    key: "company",
                    width: "150px",
                    render: (text, result) => {
                        return <CompanyPopupCell text={text} result={result} />
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR #</span>,
                    dataIndex: "hR_Number",
                    key: "hR_Number",
                    width: "170px",
                    render: (text, value) => {
                        return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Title</span>,
                    dataIndex: "hR_Title",
                    key: "hR_Title",
                    width: "200px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },


                {
                    title: <span style={popupSellHeadStyle}>Pipeline</span>,
                    dataIndex: "hR_PipelineStr",
                    key: "hR_PipelineStr",
                    width: "100px",
                    render: (text, result) => {

                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Status</span>,
                    dataIndex: "hrStatus",
                    key: "hrStatus",
                    render: (_, param) => {
                        return All_Hiring_Request_Utils.GETHRSTATUS(
                            param?.hrStatusCode,
                            param?.hrStatus
                        );
                    }
                },
                // {
                //     title: <span style={popupSellHeadStyle}>Slot/Remark</span>,
                //     dataIndex: "remarks",
                //     key: "remarks",
                //     width: "350px",
                //     render: (text, result) => {
                //         return <div style={popupSellStyle} dangerouslySetInnerHTML={{ __html: text?.replace(/\n/g, "<br/>") }}></div>
                //     }
                // }



            ];
        }

        if (isTable3Clicked) {
            if (isPipelineClicked) {
                  if (colLabelVal === "Active Pipeline" || colLabelVal === 'Assigned') {
                    return [
                        {
                            title: <span style={popupSellHeadStyle}>Created Date</span>,
                            dataIndex: "actionDateStr",
                            key: "actionDateStr",
                            width: "150px",
                            render: (text) => {
                                return <span style={popupSellStyle}>{text}</span>
                            }
                        }, {
                            title: <span style={popupSellHeadStyle}>Company</span>,
                            dataIndex: "company",
                            key: "company",
                            width: "150px",
                            render: (text) => {
                                return <span style={popupSellStyle}>{text}</span>
                            }
                        },
                        {
                            title: <span style={popupSellHeadStyle}>HR #</span>,
                            dataIndex: "hR_Number",
                            key: "hR_Number",
                            width: "170px",
                            render: (text, value) => {
                                return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                            }
                        },
                        {
                            title: <span style={popupSellHeadStyle}>HR Title</span>,
                            dataIndex: "hR_Title",
                            key: "hR_Title",
                            width: "200px",
                            render: (text) => {
                                return <span style={popupSellStyle}>{text}</span>
                            }
                        },
                        {
                            title: <span style={popupSellHeadStyle}>HR Pipeline</span>,
                            dataIndex: "hR_PipelineStr",
                            key: "hR_PipelineStr",
                            width: "170px",
                            render: (text) => {
                                return <span style={popupSellStyle}>{text}</span>
                            }
                        },
                        {
                            title: <span style={popupSellHeadStyle}>HR Status</span>,
                            dataIndex: "hrStatus",
                            key: "hrStatus",
                            width: "170px",
                            render: (_, param) => {
                                return All_Hiring_Request_Utils.GETHRSTATUS(
                                    param?.hrStatusCode,
                                    param?.hrStatus
                                );
                            }
                        },

                        {
                            title: <span style={popupSellHeadStyle}># Open Since</span>,
                            dataIndex: "openDays",
                            key: "openDays",
                            width: "100px",
                            render: (text, param) => {
                                return <span style={popupSellStyle}>{text}</span>
                            }
                        },

                    ];
                }
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Created Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Pipeline</span>,
                        dataIndex: "hR_PipelineStr",
                        key: "hR_PipelineStr",
                        width: "170px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Carry Forward Status</span>,
                        dataIndex: "carryFwd_HRStatus",
                        key: "carryFwd_HRStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.carryFwd_HRStatusCode,
                                param?.carryFwd_HRStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    //  {
                    //     title: <span style={popupSellHeadStyle}>Carry FWD Status</span>,
                    //     dataIndex: "carryFwd_HRStatus",
                    //     key: "carryFwd_HRStatus",
                    //     width: "170px",
                    //     render: (_, param) => {
                    //         return All_Hiring_Request_Utils.GETHRSTATUS(
                    //             param?.carryFwd_HRStatusCode,
                    //             param?.carryFwd_HRStatus
                    //         );
                    //     }
                    // },
                    // {
                    //     title: <span style={popupSellHeadStyle}>HR Status</span>,
                    //     dataIndex: "hrStatus",
                    //     key: "hrStatus",
                    //     width: "200px",
                    //     render: (_, param) => {
                    //         return All_Hiring_Request_Utils.GETHRSTATUS(
                    //             param?.hrStatusCode,
                    //             param?.hrStatus
                    //         );
                    //     }
                    // }


                ];
            }


            if (isCarryForwardPipelineClicked) {

              

                return [
                    {
                        title: <span style={popupSellHeadStyle}>Created Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Pipeline</span>,
                        dataIndex: "hR_PipelineStr",
                        key: "hR_PipelineStr",
                        width: "170px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Carry Forward Status</span>,
                        dataIndex: "carryFwd_HRStatus",
                        key: "carryFwd_HRStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.carryFwd_HRStatusCode,
                                param?.carryFwd_HRStatus
                            );
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    // {
                    //     title: <span style={popupSellHeadStyle}>HR Status</span>,
                    //     dataIndex: "hrStatus",
                    //     key: "hrStatus",
                    //     width: "200px",
                    //     render: (_, param) => {
                    //         return All_Hiring_Request_Utils.GETHRSTATUS(
                    //             param?.hrStatusCode,
                    //             param?.hrStatus
                    //         );
                    //     }
                    // }


                ];
            }

            if (colLabelVal === "R1" || colLabelVal === "R2" || colLabelVal === "R3" ||  colLabelVal === "R1S" || colLabelVal === "R2S" || colLabelVal === "R3S" || colLabelVal === 'Int. Reject') {
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Action Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text, result) => {
                            return <CompanyPopupCell text={text} result={result} />
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                     {
                        title: <span style={popupSellHeadStyle}>HR Status</span>,
                        dataIndex: "hrStatus",
                        key: "hrStatus",
                        width: "170px",
                        render: (_, param) => {
                            return All_Hiring_Request_Utils.GETHRSTATUS(
                                param?.hrStatusCode,
                                param?.hrStatus
                            );
                        }
                    },

                    {
                        title: <span style={popupSellHeadStyle}>Talent</span>,
                        dataIndex: "talent",
                        key: "talent",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },

                    {
                        title: <span style={popupSellHeadStyle}>Slot/Remark</span>,
                        dataIndex: "remarks",
                        key: "remarks",
                        width: "350px",
                        render: (text, result) => {
                            return <div style={popupSellStyle} dangerouslySetInnerHTML={{ __html: text?.replace(/\n/g, "<br/>") }}></div>
                        }
                    }
                ];
            }


            if (colLabelVal === "Profile Shipped") {
                return [
                    {
                        title: <span style={popupSellHeadStyle}>Action Date</span>,
                        dataIndex: "actionDateStr",
                        key: "actionDateStr",
                        width: "150px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    }, {
                        title: <span style={popupSellHeadStyle}>Company</span>,
                        dataIndex: "company",
                        key: "company",
                        width: "150px",
                        render: (text, result) => {
                            return <CompanyPopupCell text={text} result={result} />
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR #</span>,
                        dataIndex: "hR_Number",
                        key: "hR_Number",
                        width: "170px",
                        render: (text, value) => {
                            return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>HR Title</span>,
                        dataIndex: "hR_Title",
                        key: "hR_Title",
                        width: "200px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}>Talent</span>,
                        dataIndex: "talent",
                        key: "talent",
                        width: "100px",
                        render: (text) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                    {
                        title: <span style={popupSellHeadStyle}># Open Since</span>,
                        dataIndex: "openDays",
                        key: "openDays",
                        width: "100px",
                        render: (text, param) => {
                            return <span style={popupSellStyle}>{text}</span>
                        }
                    },
                ];
            }

            return [
                {
                    title: <span style={popupSellHeadStyle}>Action Date</span>,
                    dataIndex: "actionDateStr",
                    key: "actionDateStr",
                    width: "150px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                }, {
                    title: <span style={popupSellHeadStyle}>Company</span>,
                    dataIndex: "company",
                    key: "company",
                    width: "150px",
                    render: (text, result) => {
                        return <CompanyPopupCell text={text} result={result} />
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR #</span>,
                    dataIndex: "hR_Number",
                    key: "hR_Number",
                    width: "170px",
                    render: (text, value) => {
                        return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Title</span>,
                    dataIndex: "hR_Title",
                    key: "hR_Title",
                    width: "200px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>Talent</span>,
                    dataIndex: "talent",
                    key: "talent",
                    width: "100px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },

                {
                    title: <span style={popupSellHeadStyle}>Revenue</span>,
                    dataIndex: "revenueStr",
                    key: "revenueStr",
                    width: "100px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },

                {
                    title: <span style={popupSellHeadStyle}>HR Status</span>,
                    dataIndex: "hrStatus",
                    key: "hrStatus",
                    width: "170px",
                    render: (_, param) => {
                        return All_Hiring_Request_Utils.GETHRSTATUS(
                            param?.hrStatusCode,
                            param?.hrStatus
                        );
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}># Open Since</span>,
                    dataIndex: "openDays",
                    key: "openDays",
                    width: "100px",
                    render: (text, param) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },

            ];
        }

        if (isTable5Clicked) {
            return [
                {
                    title: <span style={popupSellHeadStyle}>Action Date</span>,
                    dataIndex: "actionDateStr",
                    key: "actionDateStr",
                    width: "150px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                }, {
                    title: <span style={popupSellHeadStyle}>Company</span>,
                    dataIndex: "company",
                    key: "company",
                    width: "150px",
                    render: (text, result) => {
                        return <CompanyPopupCell text={text} result={result} />
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR #</span>,
                    dataIndex: "hR_Number",
                    key: "hR_Number",
                    width: "170px",
                    render: (text, value) => {
                        return <a href={`/allhiringrequest/${value.hR_ID}`} style={{ textDecoration: 'underline', ...popupSellStyle }} target="_blank" rel="noreferrer">{text}</a>;  // Replace `/client/${text}` with the appropriate link you need

                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Title</span>,
                    dataIndex: "hR_Title",
                    key: "hR_Title",
                    width: "200px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>Talent</span>,
                    dataIndex: "talent",
                    key: "talent",
                    width: "100px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },

                {
                    title: <span style={popupSellHeadStyle}>Revenue</span>,
                    dataIndex: "revenueStr",
                    key: "revenueStr",
                    width: "100px",
                    render: (text) => {
                        return <span style={popupSellStyle}>{text}</span>
                    }
                },
                {
                    title: <span style={popupSellHeadStyle}>HR Status</span>,
                    dataIndex: "hrStatus",
                    key: "hrStatus",

                    render: (_, param) => {
                        return All_Hiring_Request_Utils.GETHRSTATUS(
                            param?.hrStatusCode,
                            param?.hrStatus
                        );
                    }
                },
            ];
        }

    }

    const handleSearchInput = (value) => {
        setSearchTerm(value);
        const filteredData = hrTalentList.filter((talent) =>
            talent.talent.toLowerCase().includes(value.toLowerCase()) ||
            (talent.email && talent.email.toLowerCase().includes(value.toLowerCase()))
        );
        setFilteredTalentList(filteredData);
    };

    const getTalentProfilesDetailsfromTable = async (
        result,
        DateType, Date
    ) => {
        const range = periodRange(DateType, Date);
        setShowTalentProfiles(true);
        setInfoforProfile(result);
        setIsTable1Clicked(true)
        let FromDateStr = TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[0]?.trim() : ""
        let ToDateStr = TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[1]?.trim() : ""
        let query = `?TAHeadUserID=${selectedHead}&FilterTab=${TAB_NAME_MAP[DateType] || DateType}&FilterValue=${getDateRangeValue(DateType, range)}&FilterMonth=${moment(range.from).format('MM')}&FilterYear=${moment(range.from).format('YYYY')}&Stage_Id=${result.stage_ID}&ToDateStr=${ToDateStr}&FromDateStr=${FromDateStr}`

        setLoadingTalentProfile(true);
        const hrResult = await TaDashboardDAO.getHRTalentsWiseScrumDashboardDAO(query);
        setLoadingTalentProfile(false);

        if (hrResult.statusCode === HTTPStatusCode.OK) {
            setHRTalentList(hrResult.responseBody);
            setFilteredTalentList(hrResult.responseBody);

        } else {
            setHRTalentList([]);
            setFilteredTalentList([]);

        }
    };


    const getTalentProfilesDetailsfromTable2 = async (
        result,
        DateType, Date
    ) => {
        const range = periodRange(DateType, Date);
        setShowTalentProfiles(true);
        setInfoforProfile(result);
        setIsTable2Clicked(true)

        let query = `?TAHeadUserID=${selectedHead}&FilterTab=${TAB_NAME_MAP[DateType] || DateType}&FilterValue=${getDateRangeValue(DateType, range)}&FilterMonth=${moment(range.from).format('MM')}&FilterYear=${moment(range.from).format('YYYY')}&Stage_Id=${result.stage_ID}`

        setLoadingTalentProfile(true);
        const hrResult = await TaDashboardDAO.getHRTalentsWiseScrumDashboard2DAO(query);
        setLoadingTalentProfile(false);

        if (hrResult.statusCode === HTTPStatusCode.OK) {
            setHRTalentList(hrResult.responseBody);
            setFilteredTalentList(hrResult.responseBody);

        } else {
            setHRTalentList([]);
            setFilteredTalentList([]);

        }
    };


    const getTalentProfilesDetailsfromTable3 = async (
        result,
        DateType, Date, stageID
    ) => {
        const range = periodRange(DateType, Date);
        setShowTalentProfiles(true);
        setInfoforProfile(result);
        setIsTable3Clicked(true)
        let FromDateStr = TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[0]?.trim() : ""
        let ToDateStr = TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[1]?.trim() : ""

        let query = `?TAHeadUserID=${selectedHead}&FilterTab=${TAB_NAME_MAP[DateType] || DateType}&FilterValue=${getDateRangeValue(DateType, range)}&FilterMonth=${moment(range.from).format('MM')}&FilterYear=${moment(range.from).format('YYYY')}&Stage_Id=${stageID}&TAUserID=${result.tA_UserID}&ToDateStr=${ToDateStr}&FromDateStr=${FromDateStr}`

        setLoadingTalentProfile(true);
        const hrResult = await TaDashboardDAO.getHRTalentsWiseScrumDashboard3DAO(query);
        setLoadingTalentProfile(false);

        if (hrResult.statusCode === HTTPStatusCode.OK) {
            setHRTalentList(hrResult.responseBody);
            setFilteredTalentList(hrResult.responseBody);

        } else {
            setHRTalentList([]);
            setFilteredTalentList([]);

        }
    };

    const getTalentProfilesDetailsfromTable5 = async (
        result,
        DateType, Date, stageID
    ) => {
        const range = periodRange(DateType, Date);
        setShowTalentProfiles(true);
        setInfoforProfile(result);
        setIsTable5Clicked(true)

        let FromDateStr = TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[0]?.trim() : ""
        let ToDateStr = TAB_NAME_MAP[logDateType] === 'R' ? getDateRangeValue(logDateType, range).split('to')[1]?.trim() : ""

        let query = `?TAHeadUserID=${selectedHead}&FilterTab=${TAB_NAME_MAP[DateType] || DateType}&FilterValue=${getDateRangeValue(DateType, range)}&FilterMonth=${moment(range.from).format('MM')}&FilterYear=${moment(range.from).format('YYYY')}&Stage_Id=${stageID}&TAUserID=${result.tA_UserID}&ToDateStr=${ToDateStr}&FromDateStr=${FromDateStr}`

        setLoadingTalentProfile(true);
        const hrResult = await TaDashboardDAO.getHRTalentsWiseScrumDashboard5DAO(query);
        setLoadingTalentProfile(false);

        if (hrResult.statusCode === HTTPStatusCode.OK) {
            setHRTalentList(hrResult.responseBody);
            setFilteredTalentList(hrResult.responseBody);

        } else {
            setHRTalentList([]);
            setFilteredTalentList([]);

        }
    };

    const getTotal = (data, field) => {
        return data.reduce((total, item) => {
            const value = item[field];

            if (value === null || value === undefined || value === '') {
                return total;
            }

            // Handles values like "$3,300"
            const number = Number(
                String(value).replace(/[$,₹\s]/g, '')
            );

            return total + (isNaN(number) ? 0 : number);
        }, 0);
    };

    const RenderExpCell = ({ row, m, logDateType, logDate }) => {
        return (
            <td className={`datacell`} key={m.key}> <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable5(row, logDateType, logDate, m.stageID);
                    setColTextVal(row?.[m.key])
                    setColLabelVal(m.label)
                }}>{row?.[m.key] ?? ''}</span></td>
        );
    }

    const RenderTATotalCell = ({ taData, m }) => {
        let totalVal = getTotal(taData, m.key)

        if (m.key === 'tA_PipelineStr' || m.key === 'tA_PreonboardingCarryFwdPipelineStr' ||
            m.key === 'tA_ThismonthPipelineStr' || m.key === 'tA_TotalPipelineStr' || m.key === 'tA_TotalActivePipelineStr' ||
            m.key === 'negotiationRevenueStr' || m.key === 'backoutRevenueStr' || m.key === 'dropoutRevenueStr' || m.key === 'joinedRevenueStr'
            || m.key === 'postJoinedBackoutRevenueStr'
        ) {
            return <td className="rowlabel datacell">{totalVal ? `${totalVal?.toLocaleString('en-IN', {
                style: 'currency',
                currency: 'INR',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            })}` : ''}</td>
        }

        if (m.key === 'net_selection') {
            let val = getTotal(taData, 'negotiationRevenue') - (getTotal(taData, 'dropoutRevenue') + getTotal(taData, 'backoutRevenue'))
            return <td className="rowlabel datacell">{val ? val?.toLocaleString('en-IN', {
                style: 'currency',
                currency: 'INR',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }) : ""}</td>
        }

        if (m.key === 'net_joined') {
            // const revenueNumber = Number(row.joinedRevenueStr.replace(/[^\d]/g, ""));
            //   let val = row.joinedRevenue - row.postJoinedBackoutRevenue
            let val = getTotal(taData, 'joinedRevenue') - getTotal(taData, 'postJoinedBackoutRevenue')
            return <td className="rowlabel datacell">{val ? val?.toLocaleString('en-IN', {
                style: 'currency',
                currency: 'INR',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }) : ""}</td>
        }
        return <td className="rowlabel datacell">{totalVal ? `${totalVal}` : ''}</td>
    }


    const RenderTACell = ({ c, row, idx, performanceDateType, performanceDate }) => {
        if (c.key === 'tA_PipelineStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'CFP');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                    setIsCarryForwardPipelineClicked(true);

                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'tA_PreonboardingCarryFwdPipelineStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'CFPP');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                    setIsCarryForwardPipelineClicked(true);
                    setIsPipelineClicked(true);
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'tA_TotalPipelineStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'TP');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                    setIsCarryForwardPipelineClicked(true);
                    setIsPipelineClicked(true);
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'tA_TotalActivePipelineStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'TAP');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                    setIsCarryForwardPipelineClicked(true);
                    setIsPipelineClicked(true);
                }}>{row[c.key]}</span> : ''}</td>
        }



        if (c.key === 'tA_ThismonthPipelineStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'TMP');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                    setIsCarryForwardPipelineClicked(true);
                    setIsPipelineClicked(true);
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'tA_TotalPipelineStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'TP');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                    setIsCarryForwardPipelineClicked(true);
                    setIsPipelineClicked(true);
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'profilesShared') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'PS');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'postJoinedBackoutRevenueStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'PJB');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)

                }}>{row[c.key]}</span> : ''}</td>
        }
            if (c.key === 'r1InterviewScheduled' || c.key === 'r2InterviewScheduled' || c.key === 'r3InterviewScheduled') {
            const stageMap = {
                r1InterviewScheduled: 'R1S',
                r2InterviewScheduled: 'R2S',
                r3InterviewScheduled: 'R3S',
            };
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, stageMap[c.key]);
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'r1InterviewCompleted') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'R1');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'r2InterviewCompleted') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'R2');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'r3InterviewCompleted') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'R3');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }


        if (c.key === 'interviewReject') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'IR');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }


        if (c.key === 'selection' || c.key === 'negotiationRevenueStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'SEL');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }


        if (c.key === 'backout') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'B');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'dropout') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'D');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }

        if (c.key === 'joined') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'JOIN');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }


        if (c.key === 'joinedRevenueStr') {
            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable3(row, performanceDateType, performanceDate, 'JR');
                    setColTextVal(row[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>
        }



        if (c.key === 'backoutRevenueStr') {

            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable5(row, performanceDateType, performanceDate, 'B');
                    setColTextVal(row?.[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>

        }

        if (c.key === 'dropoutRevenueStr') {

            return <td className="datacell" key={c.key}>{row[c.key] ? <span
                style={{
                    fontWeight: "bold",
                    textDecoration: "underline",
                    cursor: "pointer",
                }}
                onClick={() => {
                    getTalentProfilesDetailsfromTable5(row, performanceDateType, performanceDate, 'D');
                    setColTextVal(row?.[c.key])
                    setColLabelVal(c.label)
                }}>{row[c.key]}</span> : ''}</td>

        }

        if (c.key === 'net_selection') {
            let val = row.negotiationRevenue - (row.dropoutRevenue + row.backoutRevenue)
            return <td className="datacell" key={c.key}>{val ? val?.toLocaleString('en-IN', {
                style: 'currency',
                currency: 'INR',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }) : ""}</td>
        }

        if (c.key === 'net_joined') {
            // const revenueNumber = Number(row.joinedRevenueStr.replace(/[^\d]/g, ""));
            let val = row.joinedRevenue - row.postJoinedBackoutRevenue
            return <td className="datacell" key={c.key}>{val ? val?.toLocaleString('en-IN', {
                style: 'currency',
                currency: 'INR',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }) : ""}</td>
        }

        return <td className="datacell" key={c.key}>{row[c.key] ? row[c.key] : ''}</td>
    }



    // ============================================================
    // RENDER
    // ============================================================
    return (
        <div className="wrap" style={{ overflow: 'scroll', marginBottom: '80px' }}>
            <header>
                <div className="title-block">
                    {/* <p className="eyebrow">Talent Operations · NASA POD · Uplers</p>
                    <h1>Ops Dashboard</h1> */}
                </div>
            </header>


            {/* ---------- 3. Team Performance ---------- */}
            <section className="card">
                <div className="card-head">
                    <div className="htitle"><span className="num">3</span>Team Performance</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Dropdown dropdownRender={() => columnPickerOverlay} trigger={['click']} placement="bottomRight">
                            <button type="button" className="btn-ghost">Show / Hide Columns ▾</button>
                        </Dropdown>
                        <DateNav
                            date={performanceDate}
                            period={performanceDateType}
                            periods={['D', 'W', 'M', 'Q', 'R']}
                            onDateChange={setPerformanceDate}
                            onPeriodChange={setPerformanceDateType}
                            loading={taLoading}
                        />
                    </div>
                </div>
                <div className="table-wrap">

                    <table className="grid ta">
                        <thead>
                            <tr>
                                <th>TA</th>
                                {TA_COLUMNS.filter(c => taColumns.includes(c.key)).map((c) => <th key={c.key}>{c.labelTag}</th>)}
                                <th>Achieved %</th>
                            </tr>
                        </thead>
                        <tbody>
                            {taLoading ? (
                                <tr>
                                    <td colSpan="25" className="datacell">
                                        <div className="table-loading">Loading…</div>
                                    </td>
                                </tr>

                            ) : (taData.length === 0 ? (
                                <tr>
                                    <td colSpan="25" className="datacell">
                                        No data available
                                    </td>
                                </tr>
                            ) :


                                taData.map((row, idx) => {
                                    const pct = pctOf(row.goal, row.joined);
                                    return (
                                        <tr key={idx}>
                                            <td className="rowlabel">{row.recruiter}</td>
                                            {TA_COLUMNS.filter(c => taColumns.includes(c.key)).map((c) => (<RenderTACell c={c} row={row} idx={idx} performanceDate={performanceDate} performanceDateType={performanceDateType} />

                                            ))}

                                            <td className={`pct ${statusClass(pct)}`}>
                                                {/* <div className={`goalvs-readout ${statusClass(pct)}`}> */}
                                                {row.pipelinetoJoinedPerStr ? `${row.pipelinetoJoinedPerStr} %` : ''}
                                                {/* </div> */}
                                            </td>

                                        </tr>
                                    );
                                }))

                            }

                            {taData?.length > 0 && <tr key={"totalLogistics"}>
                                <td className={"rowlabel"}>Total</td>
                                {TA_COLUMNS.filter(c => taColumns.includes(c.key)).map((m) => {
                                    // const cls = metricStatus(qualLogData.goals?.[m.key], row[m.key]);
                                    return <RenderTATotalCell taData={taData} m={m} />

                                })}
                                <td className="rowlabel datacell"></td>
                                {/* <td className="rowlabel datacell">{getTotal(qualLogData, 'total_RevenueStr') ? `${getTotal(qualLogData, 'total_RevenueStr').toLocaleString('en-IN', {
                                        style: 'currency',
                                        currency: 'INR'
                                    })}` : ""}</td> */}
                            </tr>}
                        </tbody>
                    </table>

                </div>
            </section>

            <div className="row-pair">
                {/* ---------- 1. POD Productivity ---------- */}
                <section className="card" style={{ maxWidth: '395px' }}>
                    <div className="card-head">
                        <div className="htitle"><span className="num">1</span>POD Productivity</div>
                        <DateNav
                            date={podDate}
                            period={podDateType}
                            periods={['D', 'W', 'M', 'Q', 'R']}
                            onDateChange={setPODDate}
                            onPeriodChange={setPODDateType}
                            loading={funnelLoading}
                        />
                    </div>
                    <div className="table-wrap">

                        <table className="grid">
                            <thead><tr><th></th><th>Goal</th><th>Achieved</th><th>%</th></tr></thead>
                            <tbody>
                                {funnelLoading || !funnelData ? (
                                    <tr>
                                        <td colSpan="4" className="datacell">
                                            <div className="table-loading">Loading…</div>
                                        </td>
                                    </tr>

                                ) : (funnelData.length === 0 ? (
                                    <tr>
                                        <td colSpan="4" className="datacell">
                                            No data available
                                        </td>
                                    </tr>
                                ) : funnelData.map(row => <tr key={row.key}>
                                    <td className="rowlabel">{row.stage}</td>
                                    <td className="datacell">{row.goalStr ?? ''}</td>
                                    <td className="datacell">{
                                       ( row.stage_ID === "NJC" || row.stage_ID ===  "NPRC") ? row.achievedValueStr ?? '' :
                                       <span
                                        style={{
                                            fontWeight: "bold",
                                            textDecoration: "underline",
                                            cursor: "pointer",
                                        }} onClick={() => {
                                            getTalentProfilesDetailsfromTable(row, podDateType, podDate);
                                            setColTextVal(row.achievedValueStr)
                                        }} >{row.achievedValueStr ?? ''}</span>
                                        }</td>
                                    <td className={`pct ${statusClass(row.achievedPer)}`}>{row.achievedPer === null ? '' : `${row.achievedPer}`}</td>
                                </tr>)

                                )}
                            </tbody>
                        </table>

                    </div>
                </section>

                {/* ---------- 2. Pipeline & Revenue Summary ---------- */}
                <section className="card" style={{ maxWidth: '410px' }}>
                    <div className="card-head">
                        <div className="htitle"><span className="num">2</span>Pipeline &amp; Revenue Summary</div>
                        <DateNav
                            date={pipelineDate}
                            period={pipelineDateType}
                            periods={['M', 'Q']}
                            onDateChange={setPipelineDate}
                            onPeriodChange={setPipelineDateType}
                            loading={pipeLoading}
                        />
                    </div>
                    <div className="table-wrap">

                        <table className="grid">
                            <thead>
                                <tr>
                                    <th>{pipelineDateType === 'monthly' ? 'Month' : 'Quarter'}: {periodLabel(pipelineDateType, pipelineDate)}</th>
                                    <th>Revenue</th>

                                    <th>%</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pipeLoading ? (
                                    <tr>
                                        <td colSpan="3" className="datacell">
                                            <div className="table-loading">Loading…</div>
                                        </td>
                                    </tr>

                                ) : (pipeData.length === 0 ? (
                                    <tr>
                                        <td colSpan="3" className="datacell">
                                            No data available
                                        </td>
                                    </tr>
                                ) :
                                    pipeData.map((row) => {

                                        return (
                                            <tr key={row.stage_ID}>
                                                <td className="rowlabel">{row.stage}</td>
                                                <td className="datacell">
                                                    {( row.stage_ID === "NJ12" || row.stage_ID ===  "NS") ? row.achievedValueStr ?? '' : <span
                                                    style={{
                                                        fontWeight: "bold",
                                                        textDecoration: "underline",
                                                        cursor: "pointer",
                                                    }} onClick={() => {
                                                        getTalentProfilesDetailsfromTable2(row, pipelineDateType, pipelineDate);
                                                        setColTextVal(row.achievedValueStr)

                                                    }} >{row.achievedValueStr ?? ''}</span>}</td>
                                                <td className={`pct ${statusClass(row.achievedPer)}`}>{row.achievedPer === null ? '' : `${row.achievedPer}`}</td>
                                            </tr>
                                        );
                                    }))}
                            </tbody>
                        </table>

                    </div>
                </section>

                {/* ---------- 4. Customer Experience (WOW Factor) ---------- */}
                <section className="card">
                    <div className="card-head">
                        <div className="htitle"><span className="num">4</span>Customer Experience (WOW Factor)</div>
                        <DateNav
                            date={wowDate}
                            period={wowDateType}
                            periods={['M', 'Q']}
                            onDateChange={setWowDate}
                            onPeriodChange={setWowDateType}
                            loading={wowLoading}
                        />
                    </div>
                    <div className="table-wrap">

                        <table className="grid ta qual-split">
                            <thead>
                                <tr>
                                    <th>TA</th>
                                    {QUAL_WOW_METRICS.map((m) => {
                                        // const arrow = wowSortCol === m.key ? (wowSortDir === 1 ? '▲' : '▼') : '';
                                        return (
                                            <th key={m.key} style={{ width: m?.valKey === 'avgProfileSelection' ? '75px' : '' }} className="sortable"
                                            // onClick={() => toggleWowSort(m.key)}
                                            >
                                                {m.label}
                                                {/* <span className="arrow">{arrow}</span> */}
                                            </th>
                                        );
                                    })}
                                    <th style={{ width: '120px' }}>HR #</th>
                                    <th style={{ width: '70px' }}>Revenue</th>
                                    <th >Talent<br />Status</th>
                                    <th>Client</th>
                                </tr>
                            </thead>
                            {/* <tr className="goal-row">
                                    <td className="rowlabel">Goal</td>
                                    {QUAL_WOW_METRICS.map((m) => (
                                        <td className="datacell" key={m.key}>{qualWowData?.[m.key] ?? '—'}</td>
                                    ))}
                                    <td className="datacell"></td>
                                    <td className="datacell"></td>
                                </tr> */}
                            <tbody>

                                {wowLoading ? (
                                    <td colSpan="8">
                                        <div className="table-loading">Loading…</div>
                                    </td>

                                ) : qualWowData?.length === 0 ? (
                                    <tr>
                                        <td colSpan="8" className="datacell">
                                            No data available
                                        </td>
                                    </tr>
                                ) : (qualWowData?.map((row, idx) => (
                                    <tr key={idx} className={row?.recruiter === 'Goal' ? "goal-row" : ""}>

                                        <td className={"rowlabel"}>{row?.recruiter}</td>
                                        {QUAL_WOW_METRICS?.map((m) => {
                                            // const cls = metricStatus(row?.[m.key], row[m.key]);
                                            return (
                                                <td className={`datacell `} key={m.key}>{row?.recruiter === 'Goal' ? row?.[m.key] ?? "" : <>
                                                    {row?.[m.valKey] ? row?.[m.valKey] : ""}
                                                    {row?.[m.key] === "yes" ? <img
                                                        src={TickMark}
                                                        alt="info"
                                                        style={{ width: "15px", height: "15px", marginLeft: '10px' }}
                                                    /> : <img
                                                        src={Cross}
                                                        alt="info"
                                                        style={{ width: "15px", height: "15px", marginLeft: '10px' }}
                                                    />}
                                                </>}</td>
                                            );
                                        })}
                                        <td className="datacell" >  <a href={`/allhiringrequest/${row.hR_ID}`} style={{ textDecoration: 'underline' }} target="_blank" rel="noreferrer">{row?.hR_Number ?? ''}</a>  <br /><span>{row?.hR_Title ? `${(row?.hR_Title)}` : ''}</span></td>
                                        <td className="datacell">{row?.tA_RevenueStr ?? ''}</td>
                                        <td className="datacell">{row?.talent ?? ''} <br /><strong>{row?.talentStatus}</strong></td>
                                        <td className="datacell">{row?.company} {row?.companyCategory === "Diamond" ? <img
                                            src={Diamond}
                                            alt="info"
                                            style={{ width: "15px", height: "15px", marginLeft: '10px' }}
                                        /> : ''}</td>
                                    </tr>
                                )))}

                            </tbody>
                        </table>

                    </div>
                    {/* <div className="row-actions">
                        <span className="legend-note">🟢 met/beat goal · tap a header to sort</span>
                    </div> */}
                </section>
            </div>


            {/* <div className="row-pair"> */}


            {/* ---------- 5. Customer Experience (Logistics) ---------- */}
            {/* <section className="card">
                    <div className="card-head">
                        <div className="htitle"><span className="num">5</span>Customer Experience (Logistics)</div>
                        <DateNav
                            date={logDate}
                            period={logDateType}
                            periods={['D', 'R', 'W', 'M', 'Q']}
                            onDateChange={setLogDate}
                            onPeriodChange={setLogDateType}
                            loading={logLoading}
                        />
                    </div>
                    <div className="table-wrap">

                        <table className="grid ta qual-split">
                            <thead>
                                <tr>
                                    <th>TA</th>
                                    {QUAL_LOG_METRICS.map((m) => {
                                        const arrow = logSortCol === m.key ? (logSortDir === 1 ? '▲' : '▼') : '';
                                        return (
                                            <th key={m.key} className="sortable" onClick={() => toggleLogSort(m.key)}>
                                                {m.label}<span className="arrow">{arrow}</span>
                                            </th>
                                        );
                                    })}
                                    <th>Revenue</th>
                                </tr>
                            </thead> */}
            {/* <tr className="goal-row">
                                    <td className="rowlabel">Goal</td>
                                    {QUAL_LOG_METRICS.map((m) => (
                                        <td className="datacell" key={m.key}>{row?.[m.key] ?? '—'}</td>
                                    ))}
                                    <td className="datacell"></td>
                                </tr> */}
            {/* <tbody>

                                {logLoading ? (
                                    <td colSpan="5">
                                        <div className="table-loading">Loading…</div>
                                    </td>

                                ) : qualLogData?.length === 0 ? (
                                    <tr>
                                        <td colSpan="5" className="datacell">
                                            No data available
                                        </td>
                                    </tr>
                                ) : (qualLogData?.map((row, idx) => (
                                    <tr key={idx}>
                                        <td className={"rowlabel"}>{row?.recruiter}</td>
                                        {QUAL_LOG_METRICS.map((m) => {
                                            // const cls = metricStatus(qualLogData.goals?.[m.key], row[m.key]);
                                            return <RenderExpCell row={row} m={m} logDateType={logDateType} logDate={logDate} />
                                        })}

                                        <td className="datacell">{row?.total_RevenueStr ?? ''}</td>
                                    </tr>
                                )))}

                                {qualLogData?.length > 0 && <tr key={"totalLogistics"}>
                                    <td className={"rowlabel"}>Total</td>
                                    {QUAL_LOG_METRICS.map((m) => {
                                        // const cls = metricStatus(qualLogData.goals?.[m.key], row[m.key]);
                                        return <td className="rowlabel datacell">{getTotal(qualLogData, m.key) ? `${getTotal(qualLogData, m.key).toLocaleString('en-IN', {
                                            style: 'currency',
                                            currency: 'INR'
                                        })}` : ''}</td>

                                    })}

                                    <td className="rowlabel datacell">{getTotal(qualLogData, 'total_RevenueStr') ? `${getTotal(qualLogData, 'total_RevenueStr').toLocaleString('en-IN', {
                                        style: 'currency',
                                        currency: 'INR'
                                    })}` : ""}</td>
                                </tr>}


                            </tbody>
                        </table>

                    </div> */}
            {/* <div className="row-actions">
                        <span className="legend-note">🟢 met/beat goal · tap a header to sort</span>
                    </div> */}
            {/* </section>
            </div> */}

            {/* <footer>
                Use ‹ › to browse previous/next periods · each panel's Daily / Weekly / Monthly / Quarterly view refetches from the server
            </footer> */}

            {showTalentProfiles && (
                <Modal
                    transitionName=""
                    width="1020px"
                    centered
                    footer={null}
                    open={showTalentProfiles}
                    className="engagementModalStyle"
                    onCancel={() => {
                        setSearchTerm('')
                        setShowTalentProfiles(false);
                        setIsCarryForwardPipelineClicked(false);
                        setRevenueColumn(false)
                        setIsPipelineClicked(false)
                        setIsCarryForwardPreonbordClicked(false)
                        setIsTable1Clicked(false)
                        setIsTable2Clicked(false)
                        setIsTable3Clicked(false)
                        setIsTable5Clicked(false)
                        setIsTable4Clicked(false)
                        setColLabelVal("")
                        setFilteredTalentList([]);
                    }}
                >
                    {loadingTalentProfile ?
                        <div style={{ display: "flex", height: "350px", justifyContent: 'center' }}>
                            <Spin size="large" />
                        </div> :
                        <>
                            <div
                                style={{
                                    padding: "45px 15px 10px 15px",
                                    display: "flex",
                                    gap: "10px",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                }}
                            >


                                <p style={{ marginBottom: "0.5em", marginLeft: '5px' }}>
                                    <strong>{colLabelVal ? `${colLabelVal},` : ""}  {(isTable3Clicked || isTable5Clicked) ? profileInfo?.recruiter : profileInfo?.stage} ({colTextVal})</strong>

                                </p>

                                {hasTalentColumn(ProfileColumns()) && <input
                                    type="text"
                                    placeholder="Search talent..."
                                    value={searchTerm}
                                    onChange={(e) => handleSearchInput(e.target.value)}
                                    style={{
                                        padding: "6px 10px",
                                        border: "1px solid #ccc",
                                        borderRadius: "4px",
                                        marginLeft: "auto",
                                        marginRight: "20px",
                                        minWidth: "260px",
                                    }}
                                />
                                }

                                <button
                                    className={'btn-export'}
                                    style={{ height: '35px', padding: '5px 10px', marginLeft: hasTalentColumn(ProfileColumns()) ? "" : "auto" }}
                                    onClick={() => handleTalentExport(filteredTalentList)}
                                >
                                    Export
                                </button>
                            </div>


                            {loadingTalentProfile ? (
                                <div>
                                    <Skeleton active />
                                </div>
                            ) : (
                                <div style={{ margin: "5px 10px" }}>
                                    <Table
                                        dataSource={filteredTalentList}
                                        columns={ProfileColumns()}
                                        pagination={false}
                                        scroll={{ y: "480px" }}
                                    />
                                </div>
                            )}
                            {/*                         
                                    {moveToAssessment && (
                                      <Modal
                                        width="992px"
                                        centered
                                        footer={null}
                                        open={moveToAssessment}
                                        className="commonModalWrap"
                                        // onOk={() => setVersantModal(false)}
                                        onCancel={() => {
                                          setMoveToAssessment(false);
                                          resetRemarkField("remark");
                                          clearRemarkError("remark");
                                        }}
                                      >
                                        <MoveToAssessment
                                          onCancel={() => {
                                            setMoveToAssessment(false);
                                            resetRemarkField("remark");
                                            clearRemarkError("remark");
                                          }}
                                          register={remarkregiter}
                                          handleSubmit={remarkSubmit}
                                          resetField={resetRemarkField}
                                          errors={remarkError}
                                          saveRemark={saveRemark}
                                          saveRemarkLoading={saveRemarkLoading}
                                        />
                                      </Modal>
                                    )} */}

                            <div style={{ padding: "10px 0" }}>
                                <button
                                    className={'btn-export'}
                                    style={{ height: '35px', padding: '5px 10px', marginLeft: '10px' }}
                                    onClick={() => {
                                        setSearchTerm('')
                                        setShowTalentProfiles(false);
                                        setIsCarryForwardPipelineClicked(false);
                                        setRevenueColumn(false)
                                        setIsPipelineClicked(false)
                                        setIsCarryForwardPreonbordClicked(false)
                                        setIsTable1Clicked(false)
                                        setIsTable2Clicked(false)
                                        setIsTable3Clicked(false)
                                        setIsTable4Clicked(false)
                                        setIsTable5Clicked(false)
                                        setColLabelVal("")
                                        setFilteredTalentList([]);
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </>}
                </Modal>
            )}
        </div>
    );
}

export default OPSDashboard;
