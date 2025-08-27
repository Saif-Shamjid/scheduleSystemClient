import React, { useState, useEffect } from 'react';
import { format, parseISO, addDays, subDays, isAfter, isBefore } from 'date-fns';
import SchedulePDFGenerator from './SchedulePDFGenerator';

const BusSchedulerDashboard = () => {
  // State management
  const [currentDate, setCurrentDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [schedule, setSchedule] = useState({ 
    runningBuses: [], 
    offChartBuses: [], 
    suspendedBuses: [], 
    reserveBuses: [] 
  });
  const [busUnits, setBusUnits] = useState([]);
  const [reserves, setReserves] = useState([]);
  const [todaysReserves, setTodaysReserves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('schedule');
  const [newBus, setNewBus] = useState('');
  const [reserveForm, setReserveForm] = useState({
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
    buses: [],
    location: '',
    travelCosts: {}
  });
  const [selectedBusesForReserve, setSelectedBusesForReserve] = useState([]);
  const [reintegrateForm, setReintegrateForm] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    busNumbers: [],
    targetChart: 'running'
  });
  
  // Swap state
  const [swapSource, setSwapSource] = useState({ bus: null, chart: null });
  const [swapTarget, setSwapTarget] = useState({ bus: null, chart: null });

  // Reserve pagination state
  const [reservePage, setReservePage] = useState(1);
  const [reserveTotalPages, setReserveTotalPages] = useState(1);
  const [searchBus, setSearchBus] = useState('');

  // Fetch data on component mount and date change
  useEffect(() => {
    fetchSchedule();
    fetchBusUnits();
    fetchReserves();
  }, [currentDate, activeTab]);

  // Fetch today's reserves when component mounts, date changes, OR when switching to schedule tab
  useEffect(() => {
    const loadTodaysReserves = async () => {
      if (activeTab === 'schedule') {
        const reserves = await fetchTodaysReserves(currentDate);
        setTodaysReserves(reserves);
      }
    };
    loadTodaysReserves();
  }, [currentDate, activeTab]);

  // API calls
  const fetchSchedule = async () => {
    setLoading(true);
    try {
      const response = await fetch(`http://localhost:5000/api/schedule?date=${currentDate}`);
      const data = await response.json();
      setSchedule(data);
    } catch (error) {
      console.error('Error fetching schedule:', error);
    }
    setLoading(false);
  };

  const fetchBusUnits = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/busUnits');
      const data = await response.json();
      setBusUnits(data.busUnits || []);
    } catch (error) {
      console.error('Error fetching bus units:', error);
    }
  };

  const fetchReserves = async (page = 1) => {
    try {
      const response = await fetch(`http://localhost:5000/api/reserves?page=${page}&limit=10`);
      const data = await response.json();
      setReserves(data.reserves || []);
      setReserveTotalPages(data.totalPages || 1);
      setReservePage(page);
    } catch (error) {
      console.error('Error fetching reserves:', error);
    }
  };

  // Helper function for bus comparison
  const isSameBus = (bus1, bus2) => {
    if (!bus1 || !bus2) return false;
    return bus1.busNumber === bus2.busNumber || 
           bus1._id === bus2._id || 
           bus1.position === bus2.position;
  };

  // Check if a date is today
  const isToday = (date) => {
    return format(new Date(), 'yyyy-MM-dd') === date;
  };

  // Schedule operations
  const suspendBus = async (position, chartType) => {
    try {
      const response = await fetch('http://localhost:5000/api/schedule/suspend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: currentDate, position, chartType })
      });
      
      if (response.ok) {
        fetchSchedule();
        fetchBusUnits();
        alert('Bus suspended successfully!');
      } else {
        const errorData = await response.json();
        alert(`Failed to suspend bus: ${errorData.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error suspending bus:', error);
      alert('Error suspending bus');
    }
  };

  const fetchTodaysReserves = async (date) => {
    try {
      const response = await fetch(`http://localhost:5000/api/reserves/today/active?date=${date}`);
      const data = await response.json();
      return data.activeReserves || [];
    } catch (error) {
      console.error('Error fetching today\'s reserves:', error);
      return [];
    }
  };

  const selectBusForSwap = (bus, chartType, isSource) => {
    // Disable swap for non-today dates
    if (!isToday(currentDate)) {
      alert('Swapping is only allowed for today\'s schedule');
      return;
    }
    
    if (isSource) {
      setSwapSource({ bus, chart: chartType });
    } else {
      if (chartType === 'reserve') {
        alert('Cannot target reserve positions. You can only swap reserve buses out to other positions.');
        return;
      }
      
      setSwapTarget({ bus, chart: chartType });
    }
  };

  const swapBuses = async () => {
    // Disable swap for non-today dates
    if (!isToday(currentDate)) {
      alert('Swapping is only allowed for today\'s schedule');
      return;
    }
    
    if (!swapSource.bus || !swapTarget.bus) {
      alert('Please select both source and target buses for swapping');
      return;
    }
    
    if (swapTarget.chart === 'reserve') {
      alert('Cannot swap into reserve positions. Reserve positions can only be swapped out.');
      return;
    }

    // Helper function to get position value based on chart type
    const getPositionValue = (bus, chartType) => {
      if (chartType === 'reserve') return bus._id || bus.busNumber;
      if (chartType === 'offChart' || chartType === 'suspended') return bus.index || 0;
      return bus.position;
    };
    
    try {
      const response = await fetch('http://localhost:5000/api/schedule/swap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          date: currentDate, 
          source: { 
            chart: swapSource.chart,
            position: getPositionValue(swapSource.bus, swapSource.chart)
          }, 
          target: { 
            chart: swapTarget.chart,
            position: getPositionValue(swapTarget.bus, swapTarget.chart)
          }
        })
      });
      
      if (response.ok) {
        setSwapSource({ bus: null, chart: null });
        setSwapTarget({ bus: null, chart: null });
        fetchSchedule();
        alert('Buses swapped successfully!');
      } else {
        const errorData = await response.json();
        alert(`Failed to swap buses: ${errorData.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error swapping buses:', error);
      alert('Error swapping buses');
    }
  };

  // Bus unit operations
  const addBusUnit = async () => {
    if (!newBus) {
      alert('Please enter a bus number');
      return;
    }
    
    try {
      const response = await fetch('http://localhost:5000/api/busUnits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ busNumber: newBus })
      });
      
      if (response.ok) {
        setNewBus('');
        fetchBusUnits();
        fetchSchedule();
        alert('Bus added successfully!');
      } else {
        alert('Failed to add bus');
      }
    } catch (error) {
      console.error('Error adding bus unit:', error);
      alert('Error adding bus');
    }
  };

  const deleteBusUnit = async (id) => {
    if (!window.confirm('Are you sure you want to delete this bus?')) {
      return;
    }
    
    try {
      const response = await fetch(`http://localhost:5000/api/busUnits/${id}`, {
        method: 'DELETE'
      });
      
      if (response.ok) {
        fetchBusUnits();
        fetchSchedule();
        alert('Bus deleted successfully!');
      } else {
        alert('Failed to delete bus');
      }
    } catch (error) {
      console.error('Error deleting bus unit:', error);
      alert('Error deleting bus');
    }
  };

  // Reserve operations
  const handleBusSelectionForReserve = (busNumber) => {
    // Check if bus is already in an active reserve
    const isBusInReserve = todaysReserves.some(reserve => 
      reserve.buses.some(bus => bus.busNumber === busNumber)
    );
    
    if (isBusInReserve) {
      alert(`Bus ${busNumber} is already in an active reserve and cannot be selected`);
      return;
    }
    
    if (selectedBusesForReserve.includes(busNumber)) {
      setSelectedBusesForReserve(selectedBusesForReserve.filter(bus => bus !== busNumber));
    } else {
      setSelectedBusesForReserve([...selectedBusesForReserve, busNumber]);
    }
  };

  const handleCostChange = (busNumber, cost) => {
    setReserveForm({
      ...reserveForm,
      travelCosts: {
        ...reserveForm.travelCosts,
        [busNumber]: parseFloat(cost) || 0
      }
    });
  };

  const createReserve = async () => {
    if (selectedBusesForReserve.length === 0) {
      alert('Please select at least one bus for the reserve');
      return;
    }
    
    if (!reserveForm.location) {
      alert('Please enter a location for the reserve');
      return;
    }
    
    // Check if start date is in the past
    if (isBefore(parseISO(reserveForm.startDate), new Date()) && !isToday(reserveForm.startDate)) {
      alert('Cannot create reserve with a past start date');
      return;
    }
    
    try {
      const busesWithCosts = selectedBusesForReserve.map(busNumber => ({
        busNumber,
        travelCost: reserveForm.travelCosts[busNumber] || 0
      }));

      const response = await fetch('http://localhost:5000/api/reserves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: reserveForm.startDate,
          endDate: reserveForm.endDate,
          buses: busesWithCosts,
          location: reserveForm.location
        })
      });
      
      if (response.ok) {
        setReserveForm({
          startDate: format(new Date(), 'yyyy-MM-dd'),
          endDate: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
          buses: [],
          location: '',
          travelCosts: {}
        });
        setSelectedBusesForReserve([]);
        fetchReserves();
        const updatedReserves = await fetchTodaysReserves(currentDate);
        setTodaysReserves(updatedReserves);
        fetchSchedule();
        alert('Reserve created successfully!');
      } else {
        alert('Failed to create reserve');
      }
    } catch (error) {
      console.error('Error creating reserve:', error);
      alert('Error creating reserve');
    }
  };

  // Complete or Cancel Reserve
  const completeReserve = async (reserveId, action) => {
    let completionDate;
    let reason;

    if (action === 'complete') {
      completionDate = prompt('Enter completion date (YYYY-MM-DD):', currentDate);
      if (!completionDate) return;
    } else if (action === 'cancel') {
      completionDate = prompt('Enter completion date (YYYY-MM-DD):', currentDate);
      reason = prompt('Enter cancellation reason:');
      if (reason === null) return; // User clicked cancel
    }

    try {
      const requestBody = { 
        action: action,
        ...(completionDate && { completionDate }),
        ...(reason && { reason })
      };

      const response = await fetch(`http://localhost:5000/api/reserves/${reserveId}/complete`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      if (response.ok) {
        fetchReserves();
        const updatedReserves = await fetchTodaysReserves(currentDate);
        setTodaysReserves(updatedReserves);
        fetchSchedule();
        alert(`Reserve ${action}ed successfully!${action === 'complete' ? ' Buses moved to suspend.' : ''}`);
      } else {
        const errorData = await response.json();
        alert(`Failed to ${action} reserve: ${errorData.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error(`Error ${action}ing reserve:`, error);
      alert(`Error ${action}ing reserve`);
    }
  };

  // Date navigation
  const navigateDate = (days) => {
    const newDate = days > 0 
      ? addDays(parseISO(currentDate), days)
      : subDays(parseISO(currentDate), Math.abs(days));
    setCurrentDate(format(newDate, 'yyyy-MM-dd'));
  };

  // Filter buses based on search term
  const filteredBuses = busUnits.filter(bus => 
    bus.busNumber.toLowerCase().includes(searchBus.toLowerCase()) && 
    bus.status === 'active'
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h1 className="text-3xl font-bold text-gray-800 mb-4">Bus Scheduling System</h1>
        
        {/* Date Navigation */}
        <div className="flex items-center space-x-4 mb-4">
          <button
            onClick={() => navigateDate(-1)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Previous Day
          </button>
          <input
            type="date"
            value={currentDate}
            onChange={(e) => setCurrentDate(e.target.value)}
            max={format(addDays(new Date(), 1), 'yyyy-MM-dd')}
            className="px-4 py-2 border border-gray-300 rounded-lg"
          />
          <button
            onClick={() => navigateDate(1)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            disabled={isAfter(parseISO(currentDate), subDays(new Date(), 1)) && !isToday(currentDate)}
          >
            Next Day
          </button>
          <span className="text-lg font-semibold">
            {format(parseISO(currentDate), 'EEEE, MMMM do yyyy')}
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-2 mb-4">
          {['schedule', 'buses', 'reserves'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg capitalize ${
                activeTab === tab
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-white rounded-lg shadow-md p-6">
        {/* Schedule View */}
        {activeTab === 'schedule' && (
          <div>

            <div className="flex justify-between items-center mb-4">
      <h2 className="text-2xl font-bold">Schedule for {currentDate}</h2>
      <button
        onClick={() => SchedulePDFGenerator.generatePDF(currentDate, schedule, todaysReserves)}
        className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center"
      >
        <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        Download PDF
      </button>
    </div>
            
            {/* Swap Buses Section - Only show for today */}
            {isToday(currentDate) && (
              <div className="mb-6 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                <h3 className="text-xl font-semibold mb-3">Swap Buses</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div className={`p-3 rounded-lg border-2 ${swapSource.bus ? 'border-green-500 bg-green-50' : 'border-gray-300'}`}>
                    <h4 className="font-medium mb-2">Source Bus</h4>
                    {swapSource.bus ? (
                      <div className="flex justify-between items-center">
                        <span className="font-bold">
                          {swapSource.bus.busNumber || 'BLANK'} ({swapSource.chart})
                        </span>
                        <button 
                          onClick={() => setSwapSource({ bus: null, chart: null })}
                          className="text-red-600 hover:text-red-800"
                        >
                          Clear
                        </button>
                      </div>
                    ) : (
                      <p className="text-gray-500">Select a bus from below</p>
                    )}
                  </div>
                  
                  <div className={`p-3 rounded-lg border-2 ${swapTarget.bus ? 'border-blue-500 bg-blue-50' : 'border-gray-300'}`}>
                    <h4 className="font-medium mb-2">Target Bus</h4>
                    {swapTarget.bus ? (
                      <div className="flex justify-between items-center">
                        <span className="font-bold">
                          {swapTarget.bus.busNumber || 'BLANK'} ({swapTarget.chart})
                        </span>
                        <button 
                          onClick={() => setSwapTarget({ bus: null, chart: null })}
                          className="text-red-600 hover:text-red-800"
                        >
                          Clear
                        </button>
                      </div>
                    ) : (
                      <p className="text-gray-500">Select a bus from below</p>
                    )}
                  </div>
                </div>
                
                <div className="flex justify-center mb-3">
                  <button
                    onClick={swapBuses}
                    disabled={!swapSource.bus || !swapTarget.bus}
                    className={`px-6 py-2 rounded-lg ${!swapSource.bus || !swapTarget.bus ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white`}
                  >
                    Swap Buses
                  </button>
                </div>
                
                <div className="text-sm text-gray-600 space-y-1">
                  <p className="text-center">• Select any position as source, then select any position (except reserve) as target</p>
                  <p className="text-center">• Blank positions can be selected</p>
                  <p className="text-center">• Suspended positions can be selected</p>
                  <p className="text-center">• Reserve positions can only be swapped out (not into)</p>
                </div>
              </div>
            )}
            
            {/* Running Buses */}
            <div className="mb-6">
              <h3 className="text-xl font-semibold mb-3">Running Buses (55 positions)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {schedule.runningBuses.map(bus => (
                  <div
                    key={bus.position}
                    className={`p-4 rounded-lg border ${
                      bus.isBlank
                        ? 'bg-gray-200 border-gray-300 cursor-pointer'
                        : isSameBus(swapSource.bus, bus) && swapSource.chart === 'running' 
                          ? 'bg-green-200 border-green-500 cursor-pointer' 
                          : isSameBus(swapTarget.bus, bus) && swapTarget.chart === 'running'
                            ? 'bg-blue-200 border-blue-500 cursor-pointer'
                            : 'bg-green-100 border-green-300 cursor-pointer'
                    }`}
                    onClick={() => {
                      if (!isToday(currentDate)) return;
                      if (!swapSource.bus) {
                        selectBusForSwap(bus, 'running', true);
                      } else if (!swapTarget.bus && !(isSameBus(swapSource.bus, bus) && swapSource.chart === 'running')) {
                        selectBusForSwap(bus, 'running', false);
                      }
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-bold">Position {bus.position}</span>
                      <span className="text-sm text-gray-600">{bus.departureTime}</span>
                    </div>
                    <div className="mt-2">
                      {bus.isBlank ? (
                        <span className="text-red-600 font-semibold">BLANK</span>
                      ) : (
                        <span className="text-blue-800 font-semibold">{bus.busNumber}</span>
                      )}
                    </div>
                    {!bus.isBlank && isToday(currentDate) && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          suspendBus(bus.position, 'running');
                        }}
                        className="mt-2 px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Other Charts */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Off-Chart Buses */}
              <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h3 className="text-xl font-semibold mb-3">Off-Chart Buses</h3>
                <div className="space-y-2">
                  {schedule.offChartBuses.map((bus, index) => (
                    <div
                      key={index}
                      className={`p-2 rounded ${
                        bus.isBlank 
                          ? 'bg-gray-200 cursor-pointer' 
                          : isSameBus(swapSource.bus, bus) && swapSource.chart === 'offChart' 
                            ? 'bg-green-200 border-2 border-green-500 cursor-pointer' 
                            : isSameBus(swapTarget.bus, bus) && swapTarget.chart === 'offChart'
                              ? 'bg-blue-200 border-2 border-blue-500 cursor-pointer'
                              : 'bg-white border cursor-pointer'
                      }`}
                      onClick={() => {
                        if (!isToday(currentDate)) return;
                        const busWithIndex = {...bus, index};
                        if (!swapSource.bus) {
                          selectBusForSwap(busWithIndex, 'offChart', true);
                        } else if (!swapTarget.bus && !(isSameBus(swapSource.bus, bus) && swapSource.chart === 'offChart')) {
                          selectBusForSwap(busWithIndex, 'offChart', false);
                        }
                      }}
                    >
                      {bus.isBlank ? 'BLANK' : bus.busNumber}
                      {!bus.isBlank && isToday(currentDate) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            suspendBus(index, 'offChart');
                          }}
                          className="ml-2 px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Suspended Buses */}
              <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
                <h3 className="text-xl font-semibold mb-3">Suspended Buses</h3>
                <div className="space-y-2">
                  {schedule.suspendedBuses.map((bus, index) => (
                    <div 
                      key={index} 
                      className={`p-2 rounded border ${
                        isSameBus(swapSource.bus, bus) && swapSource.chart === 'suspended' 
                          ? 'bg-green-200 border-2 border-green-500 cursor-pointer' 
                          : isSameBus(swapTarget.bus, bus) && swapTarget.chart === 'suspended'
                            ? 'bg-blue-200 border-2 border-blue-500 cursor-pointer'
                            : 'bg-white cursor-pointer'
                      }`}
                      onClick={() => {
                        if (!isToday(currentDate)) return;
                        const busWithIndex = {...bus, index};
                        if (!swapSource.bus) {
                          selectBusForSwap(busWithIndex, 'suspended', true);
                        } else if (!swapTarget.bus && !(isSameBus(swapSource.bus, bus) && swapSource.chart === 'suspended')) {
                          selectBusForSwap(busWithIndex, 'suspended', false);
                        }
                      }}
                    >
                      {bus.busNumber}
                    </div>
                  ))}
                </div>
              </div>

              {/* Reserve Buses */}
              <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                <h3 className="text-xl font-semibold mb-3">Reserve Buses for {currentDate}</h3>
                <div className="space-y-2">
                  {todaysReserves.length === 0 ? (
                    <p className="text-gray-500 text-center py-2">No active reserves for this date</p>
                  ) : (
                    todaysReserves.map(reserve => (
                      <div key={reserve._id} className="mb-4 p-3 bg-white rounded-lg border border-purple-100">
                        <div className="flex justify-between items-center mb-2">
                          <h4 className="font-semibold text-purple-800">{reserve.location}</h4>
                          <span className={`px-2 py-1 rounded text-xs ${
                            reserve.status === 'active' ? 'bg-green-100 text-green-800' :
                            reserve.status === 'completed' ? 'bg-blue-100 text-blue-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {reserve.status}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">
                          {format(parseISO(reserve.startDate), 'MMM dd')} - {format(parseISO(reserve.endDate), 'MMM dd, yyyy')}
                        </p>
                        
                        {reserve.buses.map((bus, index) => (
                          <div 
                            key={bus._id || index}
                            className={`p-2 rounded border mt-1 ${
                              isSameBus(swapSource.bus, bus) && swapSource.chart === 'reserve' 
                                ? 'bg-green-200 border-2 border-green-500 cursor-pointer' 
                                : 'bg-white cursor-pointer'
                            }`}
                            onClick={() => {
                              if (!isToday(currentDate)) return;
                              // Reserve buses can only be sources, not targets
                              if (!swapSource.bus) {
                                selectBusForSwap({...bus, reserveId: reserve._id}, 'reserve', true);
                              }
                            }}
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-medium">
                                {bus.busNumber}
                                {bus.travelCost > 0 && (
                                  <span className="text-xs text-gray-500 ml-2">(${bus.travelCost})</span>
                                )}
                              </span>
                              <span className="text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded">
                                Reserved
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bus Management */}
        {activeTab === 'buses' && (
          <div>
            <h2 className="text-2xl font-bold mb-4">Bus Unit Management</h2>
            
            {/* Add New Bus */}
            <div className="mb-6 p-4 bg-gray-50 rounded-lg">
              <h3 className="text-lg font-semibold mb-3">Add New Bus</h3>
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newBus}
                  onChange={(e) => setNewBus(e.target.value)}
                  placeholder="Enter bus number"
                  className="px-3 py-2 border border-gray-300 rounded-lg flex-1"
                />
                <button
                  onClick={addBusUnit}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  Add Bus
                </button>
              </div>
            </div>

            {/* Bus List */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {busUnits.map(bus => (
                <div key={bus._id} className="p-4 bg-white rounded-lg border shadow-sm">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-lg">{bus.busNumber}</span>
                    <span className={`px-2 py-1 rounded text-xs ${
                      bus.status === 'active' ? 'bg-green-100 text-green-800' :
                      bus.status === 'maintenance' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {bus.status}
                    </span>
                  </div>
                  <div className="mt-3 flex space-x-2">
                    <button
                      onClick={() => deleteBusUnit(bus._id)}
                      className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reserve Management */}
        {activeTab === 'reserves' && (
          <div>
            <h2 className="text-2xl font-bold mb-4">Reserve Management</h2>
            
            {/* Create Reserve */}
            <div className="mb-6 p-4 bg-gray-50 rounded-lg">
              <h3 className="text-lg font-semibold mb-3">Create New Reserve</h3>
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Start Date</label>
                    <input
                      type="date"
                      value={reserveForm.startDate}
                      onChange={(e) => setReserveForm({...reserveForm, startDate: e.target.value})}
                      min={format(new Date(), 'yyyy-MM-dd')}
                      className="px-3 py-2 border border-gray-300 rounded-lg w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">End Date</label>
                    <input
                      type="date"
                      value={reserveForm.endDate}
                      onChange={(e) => setReserveForm({...reserveForm, endDate: e.target.value})}
                      min={reserveForm.startDate}
                      className="px-3 py-2 border border-gray-300 rounded-lg w-full"
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Location</label>
                  <input
                    type="text"
                    value={reserveForm.location}
                    onChange={(e) => setReserveForm({...reserveForm, location: e.target.value})}
                    placeholder="Enter location"
                    className="px-3 py-2 border border-gray-300 rounded-lg w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Search Buses</label>
                  <input
                    type="text"
                    value={searchBus}
                    onChange={(e) => setSearchBus(e.target.value)}
                    placeholder="Search by bus number"
                    className="px-3 py-2 border border-gray-300 rounded-lg w-full mb-2"
                  />
                  
                  <label className="block text-sm font-medium mb-2">Select Buses for Reserve</label>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 border rounded-lg">
                    {filteredBuses.length === 0 ? (
                      <p className="text-gray-500 col-span-full text-center py-2">No buses found</p>
                    ) : (
                      filteredBuses.map(bus => {
                        const isBusInReserve = todaysReserves.some(reserve => 
                          reserve.buses.some(b => b.busNumber === bus.busNumber)
                        );
                        
                        return (
                          <div key={bus._id} className="flex items-center">
                            <input
                              type="checkbox"
                              id={`bus-${bus._id}`}
                              checked={selectedBusesForReserve.includes(bus.busNumber)}
                              onChange={() => handleBusSelectionForReserve(bus.busNumber)}
                              disabled={isBusInReserve}
                              className="mr-2"
                            />
                            <label 
                              htmlFor={`bus-${bus._id}`} 
                              className={`text-sm ${isBusInReserve ? 'text-gray-400' : ''}`}
                            >
                              {bus.busNumber}
                              {isBusInReserve && ' (In Reserve)'}
                            </label>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
                
                {selectedBusesForReserve.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium mb-2">Enter Travel Costs</label>
                    <div className="space-y-2">
                      {selectedBusesForReserve.map(busNumber => (
                        <div key={busNumber} className="flex items-center">
                          <span className="w-24 font-medium">{busNumber}:</span>
                          <input
                            type="number"
                            value={reserveForm.travelCosts[busNumber] || ''}
                            onChange={(e) => handleCostChange(busNumber, e.target.value)}
                            placeholder="Cost"
                            className="px-2 py-1 border border-gray-300 rounded-lg w-32"
                          />
                          <span className="ml-2">USD</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                <button
                  onClick={createReserve}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
                >
                  Create Reserve
                </button>
              </div>
            </div>

            {/* All Reserves List */}
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-semibold">All Reserves</h3>
                <div className="flex space-x-2">
                  <button
                    onClick={() => fetchReserves(reservePage - 1)}
                    disabled={reservePage === 1}
                    className={`px-3 py-1 rounded ${reservePage === 1 ? 'bg-gray-300' : 'bg-blue-600 text-white'}`}
                  >
                    Previous
                  </button>
                  <span className="px-3 py-1 bg-gray-200 rounded">
                    Page {reservePage} of {reserveTotalPages}
                  </span>
                  <button
                    onClick={() => fetchReserves(reservePage + 1)}
                    disabled={reservePage === reserveTotalPages}
                    className={`px-3 py-1 rounded ${reservePage === reserveTotalPages ? 'bg-gray-300' : 'bg-blue-600 text-white'}`}
                  >
                    Next
                  </button>
                </div>
              </div>
              
              {reserves.length === 0 ? (
                <p className="text-gray-500">No reserves found</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full bg-white border border-gray-200">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="px-4 py-2 border">Location</th>
                        <th className="px-4 py-2 border">Start Date</th>
                        <th className="px-4 py-2 border">End Date</th>
                        <th className="px-4 py-2 border">Status</th>
                        <th className="px-4 py-2 border">Buses</th>
                        <th className="px-4 py-2 border">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reserves.map(reserve => (
                        <tr key={reserve._id}>
                          <td className="px-4 py-2 border">{reserve.location}</td>
                          <td className="px-4 py-2 border">{format(parseISO(reserve.startDate), 'MMM dd, yyyy')}</td>
                          <td className="px-4 py-2 border">{format(parseISO(reserve.endDate), 'MMM dd, yyyy')}</td>
                          <td className="px-4 py-2 border">
                            <span className={`px-2 py-1 rounded text-xs ${
                              reserve.status === 'active' ? 'bg-green-100 text-green-800' :
                              reserve.status === 'completed' ? 'bg-blue-100 text-blue-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                              {reserve.status}
                            </span>
                          </td>
                          <td className="px-4 py-2 border">
                            {reserve.buses.map(bus => bus.busNumber).join(', ')}
                          </td>
                          <td className="px-4 py-2 border">
                            {reserve.status === 'active' && (
                              <div className="flex space-x-2">
                                <button
                                  onClick={() => completeReserve(reserve._id, 'complete')}
                                  className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
                                >
                                  Complete
                                </button>
                                <button
                                  onClick={() => completeReserve(reserve._id, 'cancel')}
                                  className="px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BusSchedulerDashboard;